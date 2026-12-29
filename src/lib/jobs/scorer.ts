import type { ResumeProfile } from "@/lib/ai/schemas";
import type { NormalizedJob } from "@/lib/mcp/normalizer";

const SKILL_SYNONYMS: Readonly<Record<string, string>> = {
  js: "javascript",
  ts: "typescript",
  py: "python",
  ml: "machine learning",
  dl: "deep learning",
  nlp: "natural language processing",
  genai: "generative ai",
  "gen ai": "generative ai",
  llms: "llm",
  postgres: "postgresql",
  reactjs: "react",
  "react.js": "react",
  nextjs: "next.js",
  nodejs: "node.js",
  "node.js": "node.js",
  k8s: "kubernetes",
};

export function canonicalizeSkill(skill: string): string {
  const lower = skill.trim().toLowerCase();
  return SKILL_SYNONYMS[lower] ?? lower;
}

export interface ScoredJobCandidate {
  job: NormalizedJob;
  deterministicScore: number; // 0-100
  matchedSkills: string[];
  breakdown: {
    skillScore: number;
    roleScore: number;
    seniorityScore: number;
    locationScore: number;
  };
}

/**
 * Deduplicates jobs across multiple MCP calls (search_jobs_by_resume + keyword queries)
 * by canonical HTTPS URL or normalized (company, title) pair.
 */
export function deduplicateJobs(jobs: NormalizedJob[]): NormalizedJob[] {
  const seenUrls = new Set<string>();
  const seenKeys = new Set<string>();
  const unique: NormalizedJob[] = [];

  for (const job of jobs) {
    const cleanUrl = job.jobUrl.trim().replace(/\/+$/, "").toLowerCase();
    const pairKey = `${job.company.trim().toLowerCase()}::${job.title.trim().toLowerCase()}`;

    if (seenUrls.has(cleanUrl) || seenKeys.has(pairKey)) continue;
    seenUrls.add(cleanUrl);
    seenKeys.add(pairKey);
    unique.push(job);
  }

  return unique;
}

function computeSeniorityScore(
  profile: ResumeProfile,
  jobText: string,
): number {
  const text = jobText.toLowerCase();
  const isSeniorJob = /\b(senior|sr\.?|staff|principal|lead|architect)\b/.test(text);
  const isJuniorJob = /\b(intern|internship|entry|fresher|junior|jr\.?|trainee|apprentice)\b/.test(text);

  if (profile.seniority === "intern" || profile.seniority === "entry") {
    if (isSeniorJob) return 20;
    if (isJuniorJob) return 100;
    return 70;
  }
  if (profile.seniority === "mid") {
    if (isSeniorJob) return 60;
    if (isJuniorJob) return 55;
    return 90;
  }
  if (profile.seniority === "senior" || profile.seniority === "lead") {
    if (isSeniorJob) return 100;
    if (isJuniorJob) return 30;
    return 80;
  }
  return 65;
}

function computeLocationScore(
  profile: ResumeProfile,
  job: NormalizedJob,
): number {
  const locText = `${job.location} ${job.workMode ?? ""}`.toLowerCase();
  const isRemote = /\bremote|anywhere|wfh\b/.test(locText);

  if (isRemote && (profile.remotePreference === "remote" || profile.remotePreference === "any")) {
    return 100;
  }
  if (profile.preferredLocations.length === 0) {
    return isRemote ? 100 : 75;
  }
  const matchesCity = profile.preferredLocations.some((city) =>
    locText.includes(city.trim().toLowerCase()),
  );
  if (matchesCity) return 100;
  if (isRemote) return 90;
  return 40;
}

/**
 * Computes transparent deterministic fit score (0-100):
 * 40% skill overlap + 25% role alignment + 20% seniority fit + 15% location/remote.
 */
export function scoreJobDeterministically(
  profile: ResumeProfile,
  job: NormalizedJob,
): ScoredJobCandidate {
  const resumeSkills = Array.from(
    new Set([...profile.skills, ...profile.tools].map(canonicalizeSkill).filter(Boolean)),
  );
  const jobText = `${job.title} ${job.description} ${job.skills.join(" ")}`.toLowerCase();
  const normalizedJobSkills = new Set(job.skills.map(canonicalizeSkill));

  const matchedSkills: string[] = [];
  for (const skill of resumeSkills) {
    if (normalizedJobSkills.has(skill) || jobText.includes(skill)) {
      matchedSkills.push(skill);
    }
  }

  const denominator = Math.max(1, Math.min(8, Math.max(job.skills.length, 4)));
  const skillScore = Math.min(100, Math.round((matchedSkills.length / denominator) * 100));

  const titleLower = job.title.toLowerCase();
  let roleScore = 40;
  for (const targetRole of profile.targetRoles) {
    const tokens = targetRole
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);
    if (tokens.length === 0) continue;
    const hitCount = tokens.filter((t) => titleLower.includes(t)).length;
    const ratio = Math.round((hitCount / tokens.length) * 100);
    if (ratio > roleScore) roleScore = ratio;
  }

  const seniorityScore = computeSeniorityScore(profile, `${job.title} ${job.description}`);
  const locationScore = computeLocationScore(profile, job);

  const deterministicScore = Math.round(
    skillScore * 0.4 +
      roleScore * 0.25 +
      seniorityScore * 0.2 +
      locationScore * 0.15,
  );

  return {
    job,
    deterministicScore,
    matchedSkills: matchedSkills.slice(0, 8),
    breakdown: {
      skillScore,
      roleScore,
      seniorityScore,
      locationScore,
    },
  };
}

export function combineHybridJobScore(
  deterministicScore: number,
  llmScore: number,
): number {
  return Math.max(
    0,
    Math.min(100, Math.round(deterministicScore * 0.55 + llmScore * 0.45)),
  );
}
