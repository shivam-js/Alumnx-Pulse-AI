import { describe, expect, it } from "vitest";
import {
  JOB_RERANK_PROMPT,
  KB_SYSTEM_PROMPT,
  RESUME_EXTRACTION_PROMPT,
} from "../src/lib/ai/prompts";
import { buildFlexibleFtsQuery, isMultiIntentKbQuery } from "../src/lib/rag/kb-service";

describe("RAG accuracy & response-consistency regression guards (Issues 1–6)", () => {
  it("Issue 2: detects multi-intent KB queries and keeps simple queries lean", () => {
    expect(
      isMultiIntentKbQuery(
        "What are the prerequisites, full curriculum, cohort dates, and career/placement support for the AI FDE Accelerator?",
      ),
    ).toBe(true);
    expect(isMultiIntentKbQuery("Who founded Alumnx AI Labs?")).toBe(false);
    expect(isMultiIntentKbQuery("What is the weather in Hyderabad today?")).toBe(false);
  });

  it("Issue 2: builds sanitized OR tsquery tokens without punctuation/injection chars", () => {
    const q = buildFlexibleFtsQuery(
      "prerequisites, curriculum; cohort dates & career/placement support!",
    );
    expect(q).toBeTruthy();
    expect(q).toContain(" | ");
    expect(q).toContain("prerequisites");
    expect(q).toContain("curriculum");
    expect(q).toContain("placement");
    expect(q).not.toMatch(/[,;&!']/);
    expect(buildFlexibleFtsQuery("hi")).toBeNull();
  });

  it("Issue 1: KB prompt explicitly separates regular end date from Saturday Demo Day", () => {
    expect(KB_SYSTEM_PROMPT).toMatch(/26 Feb 2027/);
    expect(KB_SYSTEM_PROMPT).toMatch(/Demo Day/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/27 Feb 2027/);
  });

  it("Issue 2: KB prompt allows partial answers instead of discarding supported facts", () => {
    expect(KB_SYSTEM_PROMPT).toMatch(/Partial vs full abstention/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/answer EVERY supported part/i);
  });

  it("Issue 3: KB prompt prevents claiming recurring timings are a complete daily schedule", () => {
    expect(KB_SYSTEM_PROMPT).toMatch(/complete daily schedule/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/not individual-day calendar agendas/i);
  });

  it("Issue 4: KB prompt enforces dual eligibility rule (no prior AI vs programming comfort)", () => {
    expect(KB_SYSTEM_PROMPT).toMatch(/no prior AI experience/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/comfortable programming/i);
  });

  it("Issue 5: KB prompt distinguishes Standard vs Placement Support, top-10 referral, and no job guarantee", () => {
    expect(KB_SYSTEM_PROMPT).toMatch(/20,060/);
    expect(KB_SYSTEM_PROMPT).toMatch(/25,000/);
    expect(KB_SYSTEM_PROMPT).toMatch(/top 10 graduates/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/BOTH plans/i);
    expect(KB_SYSTEM_PROMPT).toMatch(/does NOT guarantee a job/i);
  });

  it("Issue 6: Resume extraction prompt no longer hardcodes Hyderabad/Bengaluru example preferences", () => {
    expect(RESUME_EXTRACTION_PROMPT).toContain('"preferredLocations": []');
    expect(RESUME_EXTRACTION_PROMPT).toMatch(/NEVER assume or copy example cities/i);
  });

  it("Issue 6: Job rerank prompt guards preferred location claims & hiring probability wording", () => {
    expect(JOB_RERANK_PROMPT).toMatch(/NOT a hiring probability/i);
    expect(JOB_RERANK_PROMPT).toMatch(/resumeProfile\.preferredLocations/);
  });
});
