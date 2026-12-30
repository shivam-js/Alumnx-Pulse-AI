import { randomUUID } from "crypto";
import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  conversations,
  jobRecommendations,
  messages,
  resumes,
  type Citation,
  type JobCardPayload,
} from "@/db/schema";
import { generateWithTelemetry, type TelemetryRecord } from "@/lib/ai/client";
import { INTENT_ROUTER_PROMPT, KB_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { IntentRouteSchema, type IntentRoute } from "@/lib/ai/schemas";
import { searchJobsByKeywordFormatted } from "@/lib/jobs/rerank";
import { searchHybridKb } from "@/lib/rag/kb-service";
import {
  evaluateConversationSentimentAsync,
  persistUsageEvents,
} from "@/lib/analytics/evaluator";

export interface TurnResult {
  messageId: string;
  content: string;
  questionCategory: string;
  citations: Citation[];
  jobCards: JobCardPayload[];
  abstained: boolean;
  latencyMs: number;
  requestId: string;
  telemetry: TelemetryRecord[];
  totals: {
    inputTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    totalTokens: number;
    costUsd: number;
  };
}

const ABSTENTION_MESSAGE =
  "I don't have that information in the Alumnx AI Labs Knowledge Base. I can help you with Alumnx programs (AI FDE Accelerator & Personalised AI Mentorship), Vijender Pochampally, cohorts, success stories, career advice, or finding relevant roles on the Alumnx Jobs portal.";

const ABSTENTION_DETECT_RE =
  /don['’]t have that information|not in the alumnx|not mentioned in the knowledge base|do not have information/i;

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export function tryFastRoute(
  userMessage: string,
  hasResume: boolean,
): IntentRoute | null {
  const clean = userMessage.trim();
  const lower = clean.toLowerCase();

  // Instant greetings / thanks (0 LLM calls!)
  if (/^(hi|hello|hey|hii|helo|good (morning|afternoon|evening)|thanks|thank you|thx|bye|ok|okay)[!.?\s]*$/i.test(clean)) {
    return {
      intent: "smalltalk",
      rewrittenQuery: clean,
      questionCategory: "Others",
      confidence: 0.99,
    };
  }

  // Resume follow-ups when a resume is already attached
  if (
    hasResume &&
    /\b(skill gap|gaps?|close my|highlight|these roles|my resume|filter.*remote|above jobs|remote or hybrid)\b/i.test(
      clean,
    )
  ) {
    return {
      intent: "resume_followup",
      rewrittenQuery: clean,
      questionCategory: "Resume Review",
      confidence: 0.95,
    };
  }

  // Explicit job keyword searches
  const jobMatch = /\b(?:find|search|show|list|get)\s+(?:me\s+)?(.{2,40}?)\s+(?:jobs?|roles?|openings?|internships?)\b/i.exec(
    clean,
  );
  if (jobMatch && jobMatch[1]) {
    const kw = jobMatch[1].replace(/\b(on|at|in|the|alumnx|portal|relevant)\b/gi, "").trim();
    if (kw.length >= 2) {
      return {
        intent: "job_search_keyword",
        rewrittenQuery: clean,
        keywordQuery: kw,
        questionCategory: "Job Opportunities",
        confidence: 0.95,
      };
    }
  }

  // Clear Alumnx Knowledge Base queries (skips intent LLM call -> saves ~1.5s!)
  if (
    /\b(alumnx|vijender|found(ed|er|ers)?|cohort|accelerator|mentorship|fee|fees|cost|price|gst|duration|curriculum|week \d|demo day|orchard|placement|mock interview|success stor|alumni|contact|email|phone|address|hyderabad|talent hunt|prize|standard vs|guarantee)\b/i.test(
      lower,
    )
  ) {
    const category =
      /\b(found(ed|er|ers)?|vijender|vision|mission|contact|email|phone|address|hyderabad)\b/.test(
        lower,
      )
        ? "Founders & About"
        : /\b(fee|fees|cost|price|gst|cohort|start|date|dates|deadline|schedule|duration|week \d|standard|placement|mock interview)\b/.test(
              lower,
            )
          ? "Admission & Cohorts"
          : /\b(career|roadmap|interview|role|roles|advice|guidance)\b/.test(lower)
            ? "Career Guidance"
            : /\b(program|programs|programme|course|courses|curriculum|syllabus|accelerator|mentorship|workshop|training|capstone|orchard|project|projects|talent hunt|prize|prizes|success stor|alumni)\b/.test(
                  lower,
                )
              ? "Programs & Courses"
              : /\babout\b/.test(lower)
                ? "Founders & About"
                : "Others";

    return {
      intent: "kb_qa",
      rewrittenQuery: clean,
      questionCategory: category,
      confidence: 0.92,
    };
  }

  return null;
}

export async function runChatTurn(
  conversationId: string,
  userMessage: string,
  onStatus?: (status: string) => void,
  options?: { deferEval?: boolean },
): Promise<TurnResult> {
  const startedAt = Date.now();
  const requestId = randomUUID();
  const telemetry: TelemetryRecord[] = [];
  const db = getDb();

  // Run initial DB write + reads in parallel (saves 2 sequential RTTs!)
  const [[savedUserMsg], [convo], recentHistory, activeResumes, recentJobs] = await Promise.all([
    db
      .insert(messages)
      .values({
        conversationId,
        role: "user",
        content: userMessage,
      })
      .returning(),
    db.select().from(conversations).where(eq(conversations.id, conversationId)).limit(1),
    db
      .select({ role: messages.role, content: messages.content })
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(10),
    db
      .select()
      .from(resumes)
      .where(and(eq(resumes.conversationId, conversationId), eq(resumes.isDeleted, false)))
      .orderBy(desc(resumes.createdAt))
      .limit(1),
    db
      .select()
      .from(jobRecommendations)
      .where(eq(jobRecommendations.conversationId, conversationId))
      .orderBy(desc(jobRecommendations.createdAt))
      .limit(6),
  ]);

  if (convo && convo.title === "New Chat") {
    const cleanTitle = userMessage.trim().slice(0, 60);
    await db
      .update(conversations)
      .set({ title: cleanTitle || "New Chat", lastMessageAt: new Date() })
      .where(eq(conversations.id, conversationId));
  }

  const orderedHistory = recentHistory
    .reverse()
    .filter((m) => m.content !== userMessage || recentHistory.length === 1)
    .slice(-8);
  const historyText = orderedHistory
    .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 400)}`)
    .join("\n");
  const hasResume = activeResumes.length > 0;

  onStatus?.("Thinking...");

  // 0ms deterministic fast-path skips intent LLM call for common messages!
  const fastRoute = tryFastRoute(userMessage, hasResume);
  let route: IntentRoute = fastRoute ?? {
    intent: "kb_qa",
    rewrittenQuery: userMessage,
    questionCategory: "Others",
    confidence: 0.7,
  };

  if (!fastRoute) {
    try {
      const routed = await generateWithTelemetry({
        stage: "intent_classification",
        model: process.env.GEMINI_LITE_MODEL || undefined,
        systemInstruction: INTENT_ROUTER_PROMPT,
        contents: `Resume attached in thread: ${hasResume}\n\nRecent history:\n${historyText || "(none)"}\n\nLatest user message: ${userMessage}`,
        temperature: 0.1,
        maxOutputTokens: 220,
        responseMimeType: "application/json",
        thinkingLevel: "minimal",
        onTelemetry: (t) => telemetry.push(t),
      });
      const parsed = IntentRouteSchema.safeParse(safeParseJson(routed.text, {}));
      if (parsed.success) route = parsed.data;
    } catch {
      // Default safely to kb_qa
    }
  }

  if (
    hasResume &&
    /\b(skill gap|gaps?|close my|highlight|these roles|my resume|filter.*remote|above jobs)\b/i.test(
      userMessage,
    )
  ) {
    route.intent = "resume_followup";
  }

  let content = "";
  let citations: Citation[] = [];
  let jobCards: JobCardPayload[] = [];
  let abstained = false;

  if (route.intent === "smalltalk") {
    content =
      "Hey there! 👋 I'm **Alumnx Pulse**, your AI career assistant for **Alumnx AI Labs**.\n\nAsk me about our programs (AI FDE Accelerator, Personalised AI Mentorship), cohorts, Vijender Pochampally, success stories — or **attach your PDF/DOCX resume** to get ranked job matches from the Alumnx Jobs portal!";
  } else if (route.intent === "out_of_scope") {
    content = ABSTENTION_MESSAGE;
    abstained = true;
  } else if (route.intent === "job_search_keyword") {
    onStatus?.("Searching Alumnx Jobs portal (read-only MCP)...");
    const keyword = route.keywordQuery?.trim() || userMessage.slice(0, 60);
    const result = await searchJobsByKeywordFormatted(keyword);
    if (result.error) {
      content = result.error;
    } else if (result.jobCards.length === 0) {
      content = `I searched the Alumnx Jobs portal for **"${keyword}"** and didn't find matching open roles right now. Try another keyword like **"AI Engineer"**, **"Data Scientist"**, or **"React"** — or upload your resume for personalized matching!`;
    } else {
      jobCards = result.jobCards;
      content = `Here are the top open roles from the Alumnx Jobs portal matching **"${keyword}"**:`;
    }
  } else if (route.intent === "resume_followup" && hasResume) {
    onStatus?.("Reviewing your profile & matched roles...");
    const profileJson = JSON.stringify(activeResumes[0]?.parsedProfile ?? {});
    const jobsJson = JSON.stringify(
      recentJobs.map((j) => ({
        title: j.title,
        company: j.company,
        location: j.location,
        matchScore: j.matchScore,
        matchedSkills: j.matchedSkills,
        missingSkills: j.missingSkills,
        fitReason: j.fitReason,
      })),
    );
    const kbSnippet = await searchHybridKb("AI FDE Accelerator curriculum weeks RAG agents MCP", {
      topK: 3,
      onTelemetry: (t) => telemetry.push(t),
    }).catch(() => null);
    const programContext = kbSnippet?.chunks.map((c) => c.content).join("\n\n") ?? "";
    const gen = await generateWithTelemetry({
      stage: "resume_followup",
      systemInstruction:
        "You are Alumnx Pulse, a warm and concise career advisor. Answer the user's follow-up using their parsed resume profile, matched jobs, and the verified Alumnx program context below. Do not fabricate URLs, fees, or salaries.",
      contents: `Resume Profile:\n${profileJson}\n\nMatched Jobs:\n${jobsJson}\n\nVerified Alumnx Program Context:\n${programContext}\n\nConversation:\n${historyText}\n\nQuestion: ${userMessage}`,
      temperature: 0.3,
      maxOutputTokens: 1500,
      thinkingLevel: "minimal",
      onTelemetry: (t) => telemetry.push(t),
    });
    content = gen.text;
  } else {
    onStatus?.("Searching Alumnx Knowledge Base...");
    const rag = await searchHybridKb(route.rewrittenQuery || userMessage, {
      onTelemetry: (t) => telemetry.push(t),
    });

    if (rag.abstained) {
      content = ABSTENTION_MESSAGE;
      abstained = true;
    } else {
      onStatus?.("Crafting grounded answer...");
      citations = rag.chunks.map((chunk) => ({
        chunkId: chunk.id,
        sectionPath: chunk.sectionPath,
        score: Number((chunk.vectorScore ?? chunk.rrfScore).toFixed(3)),
      }));

      const context = rag.chunks
        .map((chunk, i) => `[Source ${i + 1}: ${chunk.sectionPath}]\n${chunk.content}`)
        .join("\n\n");

      const gen = await generateWithTelemetry({
        stage: "kb_generation",
        systemInstruction: KB_SYSTEM_PROMPT,
        contents: `<KB_CONTEXT>\n${context}\n</KB_CONTEXT>\n\nConversation history:\n${historyText || "(start)"}\n\nUser question: ${userMessage}`,
        temperature: 0.2,
        maxOutputTokens: 2048,
        thinkingLevel: "minimal",
        onTelemetry: (t) => telemetry.push(t),
      });
      content = gen.text.trim();
      abstained = ABSTENTION_DETECT_RE.test(content);
    }
  }

  const latencyMs = Date.now() - startedAt;

  // Update user message category too
  if (savedUserMsg) {
    await db
      .update(messages)
      .set({ questionCategory: route.questionCategory })
      .where(eq(messages.id, savedUserMsg.id));
  }

  const [savedAiMsg] = await db
    .insert(messages)
    .values({
      conversationId,
      role: "assistant",
      content,
      questionCategory: route.questionCategory,
      citations,
      jobCards,
      abstained,
      latencyMs,
    })
    .returning();

  const messageId = savedAiMsg?.id ?? randomUUID();

  // Persist primaryCategory from the routed category if unset or still "Others"
  // so conversations never display stale "Others" even if async sentiment eval skips.
  if (
    route.questionCategory &&
    (!convo?.primaryCategory ||
      (convo.primaryCategory === "Others" && route.questionCategory !== "Others"))
  ) {
    await db
      .update(conversations)
      .set({ primaryCategory: route.questionCategory })
      .where(eq(conversations.id, conversationId));
  }

  await persistUsageEvents(conversationId, messageId, requestId, telemetry);

  if (jobCards.length > 0 && savedAiMsg) {
    await db.insert(jobRecommendations).values(
      jobCards.map((card) => ({
        conversationId,
        messageId: savedAiMsg.id,
        resumeId: activeResumes[0]?.id ?? null,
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

  // Trigger non-blocking AI sentiment evaluation (or defer to Next.js after() on Vercel!)
  if (savedAiMsg && !options?.deferEval) {
    void evaluateConversationSentimentAsync(conversationId, savedAiMsg.id, requestId);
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

  return {
    messageId,
    content,
    questionCategory: route.questionCategory,
    citations,
    jobCards,
    abstained,
    latencyMs,
    requestId,
    telemetry,
    totals,
  };
}
