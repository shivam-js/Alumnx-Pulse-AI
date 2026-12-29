import { describe, expect, it } from "vitest";
import type { ResumeProfile } from "@/lib/ai/schemas";
import { filterToVerifiedMcpUrls, normalizeMcpJobs } from "@/lib/mcp/normalizer";
import {
  combineHybridJobScore,
  deduplicateJobs,
  scoreJobDeterministically,
} from "@/lib/jobs/scorer";

const sampleProfile: ResumeProfile = {
  candidateSummary: "Entry-level AI Engineer skilled in Python, FastAPI, LLM apps, and PostgreSQL.",
  skills: ["Python", "ML", "GenAI", "SQL"],
  tools: ["FastAPI", "PostgreSQL", "Docker"],
  experienceYears: 1,
  seniority: "entry",
  targetRoles: ["AI Engineer", "Backend Engineer"],
  domains: ["AI"],
  education: ["B.Tech CS"],
  certifications: [],
  preferredLocations: ["Bengaluru"],
  remotePreference: "remote",
  searchKeywords: ["AI Engineer", "Python FastAPI"],
};

describe("MCP Normalizer, Deduplication & Hybrid Job Scoring", () => {
  it("parses the exact live Alumnx Jobs MCP Markdown output format", () => {
    const livePayload = {
      content: [
        {
          type: "text",
          text: `Here are jobs matching your resume's skills and experience:

1. **AI Automation Engineer** at DataBeat
   Experience: 0-3 yrs | Location: Hyderabad, India | India | Skills: Python, SQL, LangChain, FastAPI, LangGraph
   Apply: https://alumnx.com/jobs/7896e8d9

2. **Senior AI Engineer (Microsoft Security)**
   Mode: hybrid | Location: India | Experience: 6+ yrs
   Apply: https://alumnx.com/jobs/46653489`,
        },
      ],
    };

    const jobs = normalizeMcpJobs(livePayload, "search_jobs_by_resume");
    expect(jobs).toHaveLength(2);
    expect(jobs[0]?.title).toBe("AI Automation Engineer");
    expect(jobs[0]?.company).toBe("DataBeat");
    expect(jobs[0]?.skills).toEqual(["Python", "SQL", "LangChain", "FastAPI", "LangGraph"]);
    expect(jobs[0]?.jobUrl).toBe("https://alumnx.com/jobs/7896e8d9");
    expect(jobs[1]?.workMode).toBe("hybrid");
    expect(jobs[1]?.experience).toBe("6+ yrs");
  });

  it("normalizes MCP text JSON payloads and drops non-HTTPS URLs", () => {
    const payload = {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            jobs: [
              {
                id: "1",
                title: "AI Engineer",
                company: "Acme AI",
                location: "Remote",
                url: "https://alumnx.com/jobs/1",
                skills: ["Python", "Generative AI", "FastAPI"],
              },
              {
                id: "2",
                title: "Unsafe Job",
                company: "Bad",
                url: "javascript:alert(1)",
              },
            ],
          }),
        },
      ],
    };

    const jobs = normalizeMcpJobs(payload, "search_jobs_by_resume");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.jobUrl).toBe("https://alumnx.com/jobs/1");
  });

  it("deduplicates jobs by canonical URL or (company, title)", () => {
    const jobs = deduplicateJobs([
      {
        id: "1",
        title: "AI Engineer",
        company: "Acme AI",
        location: "Remote",
        jobUrl: "https://alumnx.com/jobs/1/",
        description: "",
        skills: [],
        sourceTool: "search_jobs_by_resume",
      },
      {
        id: "2",
        title: "AI Engineer",
        company: "Acme AI",
        location: "Remote",
        jobUrl: "https://alumnx.com/jobs/1",
        description: "",
        skills: [],
        sourceTool: "search_jobs_by_keyword",
      },
      {
        id: "3",
        title: "AI Engineer",
        company: "Beta Labs",
        location: "Bengaluru",
        jobUrl: "https://alumnx.com/jobs/3",
        description: "",
        skills: [],
        sourceTool: "search_jobs_by_keyword",
      },
    ]);

    expect(jobs).toHaveLength(2);
  });

  it("scores matching entry-level remote AI role higher than senior mismatch", () => {
    const strongMatch = scoreJobDeterministically(sampleProfile, {
      id: "strong",
      title: "Junior AI Engineer",
      company: "Alumnx Partner",
      location: "Remote",
      jobUrl: "https://alumnx.com/jobs/10",
      description: "Build Python FastAPI generative AI services with Postgres.",
      skills: ["Python", "Generative AI", "FastAPI", "PostgreSQL"],
      sourceTool: "search_jobs_by_resume",
    });

    const weakMatch = scoreJobDeterministically(sampleProfile, {
      id: "weak",
      title: "Principal Java Architect",
      company: "Legacy Corp",
      location: "Chennai",
      jobUrl: "https://alumnx.com/jobs/11",
      description: "Senior enterprise Java microservices.",
      skills: ["Java", "Spring", "Oracle"],
      sourceTool: "search_jobs_by_keyword",
    });

    expect(strongMatch.deterministicScore).toBeGreaterThan(weakMatch.deterministicScore + 40);
    expect(strongMatch.matchedSkills).toContain("generative ai");
    expect(combineHybridJobScore(80, 90)).toBe(85);
  });

  it("filters out any hallucinated URL not present in the MCP response set", () => {
    const allowed = new Set(["https://alumnx.com/jobs/real"]);
    const filtered = filterToVerifiedMcpUrls(
      [
        { jobUrl: "https://alumnx.com/jobs/real" },
        { jobUrl: "https://alumnx.com/jobs/hallucinated" },
      ],
      allowed,
    );

    expect(filtered).toEqual([{ jobUrl: "https://alumnx.com/jobs/real" }]);
  });
});
