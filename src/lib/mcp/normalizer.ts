import type { AllowedMcpTool } from "./client";

export interface NormalizedJob {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode?: string;
  experience?: string;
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
 * Parses the real Alumnx Jobs MCP Markdown output format, e.g.:
 *   1. **AI Automation Engineer** at DataBeat
 *      Experience: 0-3 yrs | Location: Hyderabad, India | India | Skills: Python, SQL, LangChain
 *      Apply: https://alumnx.com/jobs/7896e8d9
 * or:
 *   1. **Senior AI Engineer (Microsoft Security)**
 *      Mode: hybrid | Location: India | Experience: 6+ yrs
 *      Apply: https://alumnx.com/jobs/46653489
 */
export function parseMarkdownMcpJobs(
  markdown: string,
  sourceTool: AllowedMcpTool,
): NormalizedJob[] {
  const jobs: NormalizedJob[] = [];
  // Split at each numbered item start (e.g. "1. **", "2. **")
  const sections = markdown.split(/\n(?=\d+\.\s+\*\*)/);

  for (const block of sections) {
    const headerMatch = /^\d+\.\s+\*\*(.+?)\*\*(?:\s+at\s+([^\n]+))?/.exec(block.trim());
    if (!headerMatch || !headerMatch[1]) continue;

    const urlMatch = /(?:Apply|Link|URL):\s*(https:\/\/[^\s)]+)/i.exec(block);
    const jobUrl = urlMatch?.[1]?.trim() ?? "";
    if (!isValidHttpsUrl(jobUrl)) continue;

    const title = headerMatch[1].trim();
    const company = headerMatch[2]?.trim() || "Alumnx Partner";

    const modeMatch = /Mode:\s*([^|\n]+)/i.exec(block);
    const locMatch = /Location:\s*([^|\n]+)/i.exec(block);
    const expMatch = /Experience:\s*([^|\n]+)/i.exec(block);
    const skillsMatch = /Skills:\s*([^\n]+)/i.exec(block);

    const workMode = modeMatch?.[1]?.trim() || undefined;
    const location = locMatch?.[1]?.trim() || "India";
    const experience = expMatch?.[1]?.trim() || undefined;
    const skills = skillsMatch?.[1]
      ? skillsMatch[1]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const descParts: string[] = [];
    if (experience) descParts.push(`Experience: ${experience}`);
    if (workMode) descParts.push(`Mode: ${workMode}`);
    if (skills.length > 0) descParts.push(`Skills: ${skills.join(", ")}`);

    const idMatch = /\/jobs\/([A-Za-z0-9_-]+)/.exec(jobUrl);
    const id = idMatch?.[1] ?? `${company.toLowerCase()}::${title.toLowerCase()}::${jobUrl}`;

    jobs.push({
      id,
      title,
      company,
      location,
      workMode,
      experience,
      jobUrl,
      description: descParts.join(" | "),
      skills,
      sourceTool,
    });
  }

  return jobs;
}

/**
 * Safely normalizes heterogeneous MCP job tool payloads (both JSON AND Alumnx Markdown)
 * and drops any entry lacking a valid HTTPS portal URL.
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
      // Live Alumnx Jobs MCP server returns formatted Markdown numbered lists!
      return parseMarkdownMcpJobs(innerText, sourceTool);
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
    const experience = pickString(rec, ["experience", "exp"]) || undefined;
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
      experience,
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
