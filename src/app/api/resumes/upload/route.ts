import { randomUUID } from "crypto";
import { after, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { conversations, jobRecommendations, messages, resumes } from "@/db/schema";
import { getCurrentSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import type { TelemetryRecord } from "@/lib/ai/client";
import { validateResumeBuffer } from "@/lib/resume/validator";
import { extractResumeText, ResumeParseError } from "@/lib/resume/parser";
import { redactResumePii, sanitizeResumeText } from "@/lib/resume/sanitizer";
import {
  extractStructuredResumeProfile,
  matchJobsForResume,
} from "@/lib/jobs/rerank";
import { callAlumnxJobsMcp } from "@/lib/mcp/client";
import { normalizeMcpJobs } from "@/lib/mcp/normalizer";
import { evaluateConversationSentimentAsync, persistUsageEvents } from "@/lib/analytics/evaluator";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const startedAt = Date.now();
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const limit = Number(process.env.RESUME_RATE_LIMIT_PER_10MIN ?? 5);
  const rl = checkRateLimit(`resume:${session.userId}`, limit, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Resume upload limit reached. Please retry in ${rl.retryAfterSec}s.` },
      { status: 429 },
    );
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = formData.get("file");
  const conversationId = String(formData.get("conversationId") ?? "");
  if (!(file instanceof File) || !conversationId) {
    return NextResponse.json(
      { error: "Both resume file and conversationId are required." },
      { status: 400 },
    );
  }

  const db = getDb();
  const [convo] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.id, conversationId), eq(conversations.userId, session.userId)))
    .limit(1);

  if (!convo) return NextResponse.json({ error: "Conversation not found." }, { status: 404 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const maxMb = Number(process.env.MAX_RESUME_SIZE_MB ?? 5);
  const validation = validateResumeBuffer(buffer, file.name, maxMb);

  if (!validation.ok) {
    return NextResponse.json({ error: validation.message, code: validation.code }, { status: 400 });
  }

  let rawText: string;
  try {
    rawText = await extractResumeText(buffer, validation.format);
  } catch (err) {
    if (err instanceof ResumeParseError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Could not parse this file. Please upload a valid PDF or DOCX resume." },
      { status: 422 },
    );
  }

  const sanitized = sanitizeResumeText(rawText);
  const redacted = redactResumePii(sanitized);
  const requestId = randomUUID();
  const telemetry: TelemetryRecord[] = [];

  // SPEEDUP: Run LLM structured extraction IN PARALLEL with the primary read-only
  // MCP search_jobs_by_resume call! Cuts resume upload latency nearly in half.
  const [profile, preloadedResumeJobs] = await Promise.all([
    extractStructuredResumeProfile(redacted, (t) => telemetry.push(t)),
    callAlumnxJobsMcp("search_jobs_by_resume", {
      resumeText: redacted.slice(0, 4500),
      topN: 8,
    })
      .then((res) => normalizeMcpJobs(res, "search_jobs_by_resume"))
      .catch(() => []),
  ]);

  const [savedResume] = await db
    .insert(resumes)
    .values({
      userId: session.userId,
      conversationId,
      filename: file.name.slice(0, 120),
      mimeType: validation.normalizedMime,
      sizeBytes: validation.sizeBytes,
      parsedProfile: profile as unknown as Record<string, unknown>,
      extractedTextRedacted: redacted,
      isDeleted: false,
    })
    .returning();

  // Save WhatsApp-style document upload bubble
  const [userDocMsg] = await db
    .insert(messages)
    .values({
      conversationId,
      role: "user",
      content: `Uploaded resume: ${file.name}`,
      questionCategory: "Resume Review",
      attachmentMeta: {
        resumeId: savedResume!.id,
        filename: file.name.slice(0, 120),
        mimeType: validation.normalizedMime,
        sizeBytes: validation.sizeBytes,
        status: "parsed",
      },
    })
    .returning();

  if (convo.title === "New Chat") {
    await db
      .update(conversations)
      .set({ title: `Resume Match: ${file.name.slice(0, 40)}`, primaryCategory: "Resume Review" })
      .where(eq(conversations.id, conversationId));
  }

  const matchResult = await matchJobsForResume(
    profile,
    redacted,
    (t) => telemetry.push(t),
    preloadedResumeJobs,
  );
  const latencyMs = Date.now() - startedAt;

  const uniqueSkills = Array.from(new Set([...profile.skills, ...profile.tools]));
  const topSkills = uniqueSkills.slice(0, 6).join(", ");
  const assistantSummary =
    matchResult.jobCards.length > 0
      ? `Thanks for sharing your resume! I extracted **${uniqueSkills.length} skills**${topSkills ? ` (e.g. ${topSkills})` : ""} and ranked **${matchResult.jobCards.length} best-fit roles** from **${matchResult.dedupedCount} unique Alumnx Jobs listings** (${matchResult.rawCandidateCount} raw retrieved via read-only MCP).\n\n${matchResult.overallAdvice}\n\n*Percentages reflect profile-to-role relevance scores, not hiring probabilities.*`
      : matchResult.overallAdvice;

  const [savedAiMsg] = await db
    .insert(messages)
    .values({
      conversationId,
      role: "assistant",
      content: assistantSummary,
      questionCategory: "Job Opportunities",
      jobCards: matchResult.jobCards,
      latencyMs,
    })
    .returning();

  if (matchResult.jobCards.length > 0 && savedAiMsg && savedResume) {
    await db.insert(jobRecommendations).values(
      matchResult.jobCards.map((card) => ({
        conversationId,
        messageId: savedAiMsg.id,
        resumeId: savedResume.id,
        sourceTool: card.sourceTool,
        title: card.title,
        company: card.company,
        location: card.location,
        jobUrl: card.jobUrl,
        matchScore: card.matchScore,
        matchedSkills: card.matchedSkills,
        missingSkills: card.missingSkills,
        fitReason: card.fitReason,
      })),
    );
  }

  await persistUsageEvents(conversationId, savedAiMsg?.id ?? null, requestId, telemetry);

  if (savedAiMsg) {
    after(async () => {
      await evaluateConversationSentimentAsync(conversationId, savedAiMsg.id, requestId);
    });
  }

  const totals = telemetry.reduce(
    (acc, rec) => ({
      inputTokens: acc.inputTokens + rec.cost.inputTokens,
      outputTokens: acc.outputTokens + rec.cost.outputTokens,
      thinkingTokens: acc.thinkingTokens + rec.cost.thinkingTokens,
      totalTokens: acc.totalTokens + rec.cost.totalTokens,
      costUsd: Number((acc.costUsd + rec.cost.estimatedCostUsd).toFixed(8)),
    }),
    { inputTokens: 0, outputTokens: 0, thinkingTokens: 0, totalTokens: 0, costUsd: 0 },
  );

  return NextResponse.json({
    resume: {
      id: savedResume?.id,
      filename: file.name,
      sizeBytes: validation.sizeBytes,
      profile,
    },
    userMessage: userDocMsg,
    assistantMessage: savedAiMsg,
    matchMeta: {
      rawCandidateCount: matchResult.rawCandidateCount,
      dedupedCount: matchResult.dedupedCount,
    },
    telemetry,
    totals,
  });
}
