import type { JobCardPayload } from "@/db/schema";
import { generateWithTelemetry, type TelemetryRecord } from "@/lib/ai/client";
import { JOB_RERANK_PROMPT, RESUME_EXTRACTION_PROMPT } from "@/lib/ai/prompts";
import {
  JobRerankResponseSchema,
  ResumeProfileSchema,
  type ResumeProfile,
} from "@/lib/ai/schemas";
import { callAlumnxJobsMcp } from "@/lib/mcp/client";
import {
  filterToVerifiedMcpUrls,
  normalizeMcpJobs,
  type NormalizedJob,
} from "@/lib/mcp/normalizer";
import { buildUpskillTip } from "@/lib/rag/kb-service";
import { wrapUntrustedResumeForPrompt } from "@/lib/resume/sanitizer";
import { logger } from "@/lib/logger";
import {
  combineHybridJobScore,
  deduplicateJobs,
  scoreJobDeterministically,
} from "./scorer";

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export async function extractStructuredResumeProfile(
  sanitizedResumeText: string,
  onTelemetry?: (t: TelemetryRecord) => void,
): Promise<ResumeProfile> {
  const { text } = await generateWithTelemetry({
    stage: "resume_extraction",
    systemInstruction: RESUME_EXTRACTION_PROMPT,
    contents: wrapUntrustedResumeForPrompt(sanitizedResumeText),
    temperature: 0.1,
    maxOutputTokens: 1200,
    responseMimeType: "application/json",
    thinkingLevel: "low",
    onTelemetry,
  });

  const parsed = ResumeProfileSchema.safeParse(safeParseJson(text, {}));
  if (!parsed.success) {
    logger.warn("Resume JSON extraction failed strict schema check; using safe fallback");
    return {
      candidateSummary: "Candidate profile parsed from uploaded resume.",
      skills: [],
      tools: [],
      experienceYears: null,
      seniority: "unknown",
      targetRoles: ["AI Engineer"],
      domains: [],
      education: [],
      certifications: [],
      preferredLocations: [],
      remotePreference: "any",
      searchKeywords: ["AI Engineer"],
    };
  }
  return parsed.data;
}

export interface MatchJobsResult {
  jobCards: JobCardPayload[];
  overallAdvice: string;
  rawCandidateCount: number;
  dedupedCount: number;
  mcpError?: string;
}

/**
 * Multi-stage Smart Job Matching Pipeline (beats raw search_jobs_by_resume output):
 * 1. Parallel read-only MCP calls (search_jobs_by_resume + targeted search_jobs_by_keyword)
 * 2. Deduplicate by canonical HTTPS URL & (company, title)
 * 3. Deterministic weighted scoring (skill synonyms + role + seniority + location)
 * 4. Gemini 3.8 Flash semantic re-ranking + concise "why it fits" & skill gaps
 * 5. Post-LLM HTTPS URL integrity check + verified Alumnx KB upskilling bridge
 */
export async function matchJobsForResume(
  profile: ResumeProfile,
  sanitizedResumeText: string,
  onTelemetry?: (t: TelemetryRecord) => void,
): Promise<MatchJobsResult> {
  const keywords = profile.searchKeywords.slice(0, 3);

  const calls: Promise<NormalizedJob[]>[] = [
    callAlumnxJobsMcp("search_jobs_by_resume", {
      resume_text: sanitizedResumeText.slice(0, 6000),
      resume: sanitizedResumeText.slice(0, 6000),
    }).then((res) => normalizeMcpJobs(res, "search_jobs_by_resume")),
    ...keywords.map((keyword) =>
      callAlumnxJobsMcp("search_jobs_by_keyword", {
        keyword,
        query: keyword,
      }).then((res) => normalizeMcpJobs(res, "search_jobs_by_keyword")),
    ),
  ];

  const settled = await Promise.allSettled(calls);
  const collected: NormalizedJob[] = [];
  let failureCount = 0;

  for (const result of settled) {
    if (result.status === "fulfilled") {
      collected.push(...result.value);
    } else {
      failureCount += 1;
    }
  }

  if (collected.length === 0 && failureCount === settled.length) {
    return {
      jobCards: [],
      overallAdvice:
        "The Alumnx Jobs portal MCP server is temporarily unreachable. Your resume was parsed successfully — please retry in a moment or ask about skills to highlight.",
      rawCandidateCount: 0,
      dedupedCount: 0,
      mcpError: "All MCP job search calls failed.",
    };
  }

  const deduped = deduplicateJobs(collected);
  const verifiedUrlSet = new Set(deduped.map((j) => j.jobUrl));

  const scored = deduped
    .map((job) => scoreJobDeterministically(profile, job))
    .sort((a, b) => b.deterministicScore - a.deterministicScore)
    .slice(0, 10);

  if (scored.length === 0) {
    return {
      jobCards: [],
      overallAdvice:
        "No closely matching roles were returned right now. Try asking for broader keywords like 'AI Engineer', 'Data Scientist', or 'Software Engineer'.",
      rawCandidateCount: collected.length,
      dedupedCount: deduped.length,
    };
  }

  let overallAdvice =
    "Focus your applications on roles where your core stack overlaps strongly, and highlight shipped end-to-end projects.";
  const llmRankMap = new Map<
    number,
    { llmScore: number; fitReason: string; matchedSkills: string[]; missingSkills: string[] }
  >();

  try {
    const candidateDigest = scored.map((item, idx) => ({
      index: idx,
      title: item.job.title,
      company: item.job.company,
      location: item.job.location,
      workMode: item.job.workMode,
      skills: item.job.skills,
      description: item.job.description.slice(0, 350),
      deterministicScore: item.deterministicScore,
    }));

    const { text } = await generateWithTelemetry({
      stage: "job_reranking",
      systemInstruction: JOB_RERANK_PROMPT,
      contents: JSON.stringify({
        resumeProfile: {
          summary: profile.candidateSummary,
          skills: profile.skills,
          tools: profile.tools,
          experienceYears: profile.experienceYears,
          seniority: profile.seniority,
          targetRoles: profile.targetRoles,
          preferredLocations: profile.preferredLocations,
          remotePreference: profile.remotePreference,
        },
        candidates: candidateDigest,
      }),
      temperature: 0.15,
      maxOutputTokens: 1600,
      responseMimeType: "application/json",
      thinkingLevel: "low",
      onTelemetry,
    });

    const parsed = JobRerankResponseSchema.safeParse(safeParseJson(text, {}));
    if (parsed.success) {
      overallAdvice = parsed.data.overallAdvice || overallAdvice;
      for (const r of parsed.data.rankedJobs) {
        llmRankMap.set(r.index, r);
      }
    }
  } catch (err) {
    logger.warn("LLM reranking fallback to deterministic ranking", {
      error: err instanceof Error ? err.message : "unknown_rerank_error",
    });
  }

  const cards: JobCardPayload[] = scored
    .map((item, idx) => {
      const llm = llmRankMap.get(idx);
      const matchScore = llm
        ? combineHybridJobScore(item.deterministicScore, llm.llmScore)
        : item.deterministicScore;
      const missingSkills = llm?.missingSkills ?? [];
      return {
        title: item.job.title,
        company: item.job.company,
        location: item.job.location,
        workMode: item.job.workMode,
        jobUrl: item.job.jobUrl,
        matchScore,
        fitReason:
          llm?.fitReason ??
          `Matches ${item.matchedSkills.length} key skills from your resume (${item.matchedSkills.slice(0, 3).join(", ") || "role alignment"}).`,
        matchedSkills: llm?.matchedSkills?.length ? llm.matchedSkills : item.matchedSkills,
        missingSkills,
        sourceTool: item.job.sourceTool,
        upskillTip: buildUpskillTip(missingSkills),
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 6);

  return {
    jobCards: filterToVerifiedMcpUrls(cards, verifiedUrlSet),
    overallAdvice,
    rawCandidateCount: collected.length,
    dedupedCount: deduped.length,
  };
}

export async function searchJobsByKeywordFormatted(
  keyword: string,
): Promise<{ jobCards: JobCardPayload[]; error?: string }> {
  try {
    const raw = await callAlumnxJobsMcp("search_jobs_by_keyword", {
      keyword,
      query: keyword,
    });
    const normalized = deduplicateJobs(normalizeMcpJobs(raw, "search_jobs_by_keyword"));
    const verifiedUrlSet = new Set(normalized.map((j) => j.jobUrl));

    const cards: JobCardPayload[] = normalized.slice(0, 6).map((job, idx) => ({
      title: job.title,
      company: job.company,
      location: job.location,
      workMode: job.workMode,
      jobUrl: job.jobUrl,
      matchScore: Math.max(60, 95 - idx * 5),
      fitReason: `Returned from Alumnx Jobs Portal for "${keyword}".`,
      matchedSkills: job.skills.slice(0, 5),
      missingSkills: [],
      sourceTool: "search_jobs_by_keyword",
    }));

    return { jobCards: filterToVerifiedMcpUrls(cards, verifiedUrlSet) };
  } catch (err) {
    logger.error("Keyword MCP search failed", {
      error: err instanceof Error ? err.message : "unknown_error",
    });
    return {
      jobCards: [],
      error: "The Alumnx Jobs portal is temporarily unreachable. Please retry shortly.",
    };
  }
}
