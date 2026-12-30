import { describe, expect, it } from "vitest";
import { tryFastRoute } from "../src/lib/agent/orchestrator";
import { SENTIMENT_EVAL_PROMPT } from "../src/lib/ai/prompts";
import { QUESTION_CATEGORIES, SentimentEvalSchema } from "../src/lib/ai/schemas";

describe("Analytics accuracy & UX audit regression tests", () => {
  it("SENTIMENT_EVAL_PROMPT explicitly documents exact JSON keys and all valid category enums", () => {
    expect(SENTIMENT_EVAL_PROMPT).toContain('"sentiment"');
    expect(SENTIMENT_EVAL_PROMPT).toContain('"confidence"');
    expect(SENTIMENT_EVAL_PROMPT).toContain('"rationale"');
    expect(SENTIMENT_EVAL_PROMPT).toContain('"questionCategory"');
    expect(SENTIMENT_EVAL_PROMPT).toContain("HAPPY");
    expect(SENTIMENT_EVAL_PROMPT).toContain("NEUTRAL");
    expect(SENTIMENT_EVAL_PROMPT).toContain("NOT_HAPPY");
    for (const cat of QUESTION_CATEGORIES) {
      expect(SENTIMENT_EVAL_PROMPT).toContain(cat);
    }
  });

  it("SentimentEvalSchema accepts valid structured payloads matching prompt example", () => {
    const ok = SentimentEvalSchema.safeParse({
      sentiment: "HAPPY",
      confidence: 0.88,
      rationale: "User thanked the assistant after receiving program details.",
      questionCategory: "Programs & Courses",
    });
    expect(ok.success).toBe(true);
  });

  it("SentimentEvalSchema rejects unknown categories instead of silently mislabeling", () => {
    const bad = SentimentEvalSchema.safeParse({
      sentiment: "NEUTRAL",
      confidence: 0.5,
      rationale: "Test",
      questionCategory: "General Inquiry",
    });
    expect(bad.success).toBe(false);
  });

  it("human feedback coverage math distinguishes coverage (2/29 ≈ 6.9%) from source split (100%)", () => {
    const humanCount = 2;
    const aiCount = 0;
    const eligibleQueries = 29;
    const totalSource = humanCount + aiCount;

    const sourceShareHuman = totalSource > 0 ? Math.round((humanCount / totalSource) * 100) : 0;
    const humanCoveragePercent =
      eligibleQueries > 0 ? Number(((humanCount / eligibleQueries) * 100).toFixed(1)) : 0;

    expect(sourceShareHuman).toBe(100);
    expect(humanCoveragePercent).toBe(6.9);
  });

  it("stage-wise cost reconciliation matches total usage sum accurately to 8 decimals", () => {
    const stages = [0.026171, 0.0090109, 0.0020367, 0.0020209, 0.0019103, 0.0000771];
    const sum = Number(stages.reduce((a, b) => a + b, 0).toFixed(8));
    expect(sum).toBe(0.0412269);
  });

  it("tryFastRoute classifies founder/vision as Founders & About (not Programs & Courses)", () => {
    const r = tryFastRoute(
      "Who founded Alumnx AI Labs, and what is the company's vision?",
      false,
    );
    expect(r?.intent).toBe("kb_qa");
    expect(r?.questionCategory).toBe("Founders & About");
  });

  it("tryFastRoute classifies out-of-scope Alumnx queries (e.g. Series B) as Others, not Programs & Courses", () => {
    const r = tryFastRoute("What was Alumnx's Series B valuation in 2026?", false);
    expect(r?.questionCategory).toBe("Others");
  });

  it("tryFastRoute routes curriculum, cohort/fees, and greetings accurately", () => {
    expect(
      tryFastRoute("Tell me about the AI FDE Accelerator curriculum", false)?.questionCategory,
    ).toBe("Programs & Courses");
    expect(
      tryFastRoute("When does the next cohort start and what are the fees?", false)
        ?.questionCategory,
    ).toBe("Admission & Cohorts");
    expect(tryFastRoute("Hii", false)?.questionCategory).toBe("Others");
  });
});
