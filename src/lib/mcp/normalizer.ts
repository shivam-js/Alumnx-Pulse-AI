import type { AllowedMcpTool } from "./client";

export interface NormalizedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode?: string;
  jobUrl: string;
  description: string;
  skills: string[];
  postedAt?: string;
  sourceTool: AllowedMcpTool;
}

export function isValidHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function extractTextFromMcpContent(payload: unknown): string | null {
  if (typeof payload === "string") return payload;
  if (!payload || typeof payload !== "object") return null;

  const obj = payload as { content?: Array<{ type?: string; text?: string }> };
  if (Array.isArray(obj.content)) {
    const textPart = obj.content.find(
      (item) => item?.type === "text" && typeof item.text === "string",
    );
    if (textPart?.text) return textPart.text;
  }
  return null;
}

function pickString(record: Record<string, unknown>, keys: string[], fallback = ""): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return fallback;
}

function pickStringArray(record: Record<string, unknown>, keys: string[]): string[] {
  for (const key of keys) {
    const value = record[key];
    if (Array.isArray(value)) {
      return value
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim());
    }
    if (typeof value === "string" && value.trim()) {
      return value
        .split(/[,|]/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
}

/**
 * Safely normalizes heterogeneous MCP job tool payloads and drops any entry
 * that lacks a valid HTTPS portal URL.
 */
export function normalizeMcpJobs(
  rawPayload: unknown,
  sourceTool: AllowedMcpTool,
): NormalizedJob[] {
  let parsed: unknown = rawPayload;

  const innerText = extractTextFromMcpContent(rawPayload);
  if (innerText) {
    try {
      parsed = JSON.parse(innerText);
    } catch {
      return [];
    }
  }

  let items: unknown[] = [];
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    const candidate =
      record.jobs ?? record.results ?? record.data ?? record.items ?? record.matches;
    if (Array.isArray(candidate)) {
      items = candidate;
    }
  }

  const jobs: NormalizedJob[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;

    const jobUrl = pickString(rec, ["url", "jobUrl", "job_url", "link", "apply_url", "applyUrl"]);
    if (!isValidHttpsUrl(jobUrl)) continue;

    const title = pickString(rec, ["title", "job_title", "jobTitle", "role"]);
    if (!title) continue;

    const company = pickString(
      rec,
      ["company", "company_name", "companyName", "organization"],
      "Alumnx Partner",
    );
    const location = pickString(rec, ["location", "city", "region"], "Not specified");
    const workMode = pickString(rec, ["work_mode", "workMode", "mode", "remote_type"]) || undefined;
    const description = pickString(rec, ["description", "summary", "snippet", "details"]);
    const skills = pickStringArray(rec, ["skills", "tags", "required_skills", "technologies"]);
    const postedAt = pickString(rec, ["posted_at", "postedAt", "created_at"]) || undefined;
    const id =
      pickString(rec, ["id", "job_id", "jobId"]) ||
      `${company.toLowerCase()}::${title.toLowerCase()}::${jobUrl}`;

    jobs.push({
      id,
      title,
      company,
      location,
      workMode,
      jobUrl,
      description,
      skills,
      postedAt,
      sourceTool,
    });
  }

  return jobs;
}

/**
 * Post-LLM integrity guard: ensures only URLs returned verbatim by the MCP server
 * can ever be rendered to users.
 */
export function filterToVerifiedMcpUrls<T extends { jobUrl: string }>(
  items: T[],
  verifiedUrlSet: ReadonlySet<string>,
): T[] {
  return items.filter(
    (item) => isValidHttpsUrl(item.jobUrl) && verifiedUrlSet.has(item.jobUrl),
  );
}
