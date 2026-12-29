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

const KNOWN_TECH_SKILLS: readonly string[] = [
  "Python", "JavaScript", "TypeScript", "Java", "C++", "C#", "Go", "Rust", "SQL", "HTML", "CSS",
  "React", "Next.js", "Vue", "Angular", "Node.js", "Express", "FastAPI", "Flask", "Django",
  "Spring Boot", "REST API", "GraphQL", "Tailwind CSS", "Bootstrap", "Redux", "Prisma", "Drizzle",
  "PostgreSQL", "MySQL", "MongoDB", "Redis", "SQLite", "Supabase", "Firebase", "pgvector",
  "Pinecone", "ChromaDB", "Vector Databases", "Machine Learning", "Deep Learning", "NLP",
  "Generative AI", "LLMs", "RAG", "LangChain", "LangGraph", "CrewAI", "Agno", "Google ADK",
  "OpenAI API", "Gemini API", "Claude API", "MCP", "Prompt Engineering", "AI Agents",
  "PyTorch", "TensorFlow", "Scikit-learn", "Pandas", "NumPy", "Matplotlib", "Computer Vision",
  "OpenCV", "Hugging Face", "Transformers", "Docker", "Kubernetes", "AWS", "GCP", "Azure",
  "Vercel", "Git", "GitHub", "GitHub Actions", "CI/CD", "Linux", "Testing", "Vitest", "Jest",
  "Pytest", "Playwright", "Data Analysis", "Power BI", "Tableau", "Excel", "Statistics",
];

/**
 * Deterministic safety-net extractor: scans resume text for known technical skills
 * so even if an LLM omits keys or returns partial JSON, skills are NEVER 0.
 */
export function extractDeterministicSkills(resumeText: string): string[] {
  const lower = resumeText.toLowerCase();
  const found: string[] = [];
  for (const skill of KNOWN_TECH_SKILLS) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const boundary = /^[a-z0-9]/.test(skill) && /[a-z0-9]$/.test(skill);
    const re = boundary ? new RegExp(`\\b${escaped}\\b`, "i") : new RegExp(escaped, "i");
    if (re.test(lower)) {
      found.push(skill);
    }
  }
  return Array.from(new Set(found));
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    const slice =
      firstBrace !== -1 && lastBrace > firstBrace
        ? cleaned.slice(firstBrace, lastBrace + 1)
        : cleaned;
    return JSON.parse(slice) as T;
  } catch {
    return fallback;
  }
}

function toStrArr(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim());
}

/**
 * Accepts BOTH camelCase and snake_case keys from LLM output, clamps arrays safely,
 * and merges with deterministic skill extraction so profiles are always rich & valid.
 */
export function normalizeResumeProfilePayload(
  rawObj: unknown,
  fallbackResumeText: string,
): ResumeProfile {
  const rec = (rawObj && typeof rawObj === "object" ? rawObj : {}) as Record<string, unknown>;
  const detSkills = extractDeterministicSkills(fallbackResumeText);

  const llmSkills = toStrArr(rec.skills ?? rec.hard_skills ?? rec.technical_skills);
  const llmTools = toStrArr(rec.tools ?? rec.frameworks ?? rec.technologies);
  const mergedSkills = Array.from(new Set([...llmSkills, ...detSkills]));

  const rawSeniority = String(rec.seniority ?? rec.experience_level ?? "unknown").toLowerCase();
  const seniority: ResumeProfile["seniority"] =
    rawSeniority === "intern" ||
    rawSeniority === "entry" ||
    rawSeniority === "mid" ||
    rawSeniority === "senior" ||
    rawSeniority === "lead"
      ? rawSeniority
      : /\b(intern|fresher|student|graduate)\b/i.test(fallbackResumeText)
        ? "entry"
        : "unknown";

  const rawRemote = String(rec.remotePreference ?? rec.remote_preference ?? "any").toLowerCase();
  const remotePreference: ResumeProfile["remotePreference"] =
    rawRemote === "remote" || rawRemote === "hybrid" || rawRemote === "onsite"
      ? rawRemote
      : "any";

  const rawExp = rec.experienceYears ?? rec.experience_years;
  const experienceYears =
    typeof rawExp === "number" && Number.isFinite(rawExp) && rawExp >= 0 && rawExp <= 60
      ? rawExp
      : null;

  const targetRoles = toStrArr(rec.targetRoles ?? rec.target_roles);
  const rawKeywords = toStrArr(rec.searchKeywords ?? rec.search_keywords);
  const searchKeywords = (
    rawKeywords.length > 0
      ? rawKeywords
      : targetRoles.length > 0
        ? targetRoles
        : mergedSkills.slice(0, 2).length > 0
          ? ["AI Engineer", mergedSkills[0]!]
          : ["AI Engineer"]
  ).slice(0, 3);

  const candidate = {
    candidateSummary:
      typeof (rec.candidateSummary ?? rec.candidate_summary ?? rec.summary) === "string" &&
      String(rec.candidateSummary ?? rec.candidate_summary ?? rec.summary).trim().length > 0
        ? String(rec.candidateSummary ?? rec.candidate_summary ?? rec.summary).trim()
        : `Candidate profile with ${mergedSkills.length} detected technical skills.`,
    skills: mergedSkills,
    tools: llmTools,
    experienceYears,
    seniority,
    targetRoles: targetRoles.length > 0 ? targetRoles : ["AI Engineer", "Software Engineer"],
    domains: toStrArr(rec.domains),
    education: toStrArr(rec.education),
    certifications: toStrArr(rec.certifications),
    preferredLocations: toStrArr(rec.preferredLocations ?? rec.preferred_locations),
    remotePreference,
    searchKeywords,
  };

  const validated = ResumeProfileSchema.safeParse(candidate);
  if (validated.success) return validated.data;

  return {
    candidateSummary: `Candidate profile with ${detSkills.length} detected technical skills.`,
    skills: detSkills,
    tools: [],
    experienceYears: null,
    seniority: "unknown",
    targetRoles: ["AI Engineer", "Software Engineer"],
    domains: [],
    education: [],
    certifications: [],
    preferredLocations: [],
    remotePreference: "any",
    searchKeywords: ["AI Engineer"],
  };
}

export async function extractStructuredResumeProfile(
  sanitizedResumeText: string,
  onTelemetry?: (t: TelemetryRecord) => void,
): Promise<ResumeProfile> {
  try {
    const { text } = await generateWithTelemetry({
      stage: "resume_extraction",
      systemInstruction: RESUME_EXTRACTION_PROMPT,
      contents: wrapUntrustedResumeForPrompt(sanitizedResumeText),
      temperature: 0.1,
      maxOutputTokens: 1400,
      responseMimeType: "application/json",
      thinkingLevel: "minimal",
      onTelemetry,
    });

    const parsedObj = safeParseJson(text, {});
    return normalizeResumeProfilePayload(parsedObj, sanitizedResumeText);
  } catch (err) {
    logger.warn("LLM resume extraction failed; using deterministic skill extractor", {
      error: err instanceof Error ? err.message : "unknown_extract_error",
    });
    return normalizeResumeProfilePayload({}, sanitizedResumeText);
  }
}

export interface MatchJobsResult {
  jobCards: JobCardPayload[];
  overallAdvice: string;
  rawCandidateCount: number;
  dedupedCount: number;
  mcpError?: string;
}

/**
 * Multi-stage Smart Job Matching Pipeline:
 * 1. Parallel read-only MCP calls (search_jobs_by_resume + targeted search_jobs_by_keyword)
 * 2. Deduplicate by canonical HTTPS URL & (company, title)
 * 3. Deterministic weighted scoring (skill synonyms + role + seniority + location)
 * 4. LLM semantic re-ranking + concise "why it fits" & skill gaps
 * 5. Post-LLM HTTPS URL integrity check + verified Alumnx KB upskilling bridge
 */
export async function matchJobsForResume(
  profile: ResumeProfile,
  sanitizedResumeText: string,
  onTelemetry?: (t: TelemetryRecord) => void,
  preloadedResumeJobs?: NormalizedJob[],
): Promise<MatchJobsResult> {
  const keywords = profile.searchKeywords.slice(0, 2);

  const resumeCall: Promise<NormalizedJob[]> = preloadedResumeJobs
    ? Promise.resolve(preloadedResumeJobs)
    : callAlumnxJobsMcp("search_jobs_by_resume", {
        resumeText: sanitizedResumeText.slice(0, 4500),
        topN: 8,
      }).then((res) => normalizeMcpJobs(res, "search_jobs_by_resume"));

  const calls: Promise<NormalizedJob[]>[] = [
    resumeCall,
    ...keywords.map((keyword) =>
      callAlumnxJobsMcp("search_jobs_by_keyword", {
        keyword,
        topN: 6,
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
    .slice(0, 8);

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
      maxOutputTokens: 1400,
      responseMimeType: "application/json",
      thinkingLevel: "minimal",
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
      const matched =
        llm?.matchedSkills?.length && llm.matchedSkills.length > 0
          ? llm.matchedSkills
          : item.matchedSkills;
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
          (matched.length > 0
            ? `Strong overlap on ${matched.slice(0, 4).join(", ")} for this role.`
            : `Recommended based on role & experience alignment with your profile.`),
        matchedSkills: matched,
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
      topN: 8,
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
