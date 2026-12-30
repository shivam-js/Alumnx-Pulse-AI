import { describe, expect, it } from "vitest";
import { calculateUsageCost, lookupModelPricing } from "@/lib/ai/pricing";

describe("Effective-Dated Gemini Pricing & Cost Math", () => {
  it("prices gemini-3.1-flash-lite accurately at $0.25/$1.50 per 1M tokens", () => {
    const breakdown = calculateUsageCost(
      "gemini-3.1-flash-lite",
      {
        inputTokens: 1_936,
        outputTokens: 291,
        thinkingTokens: 0,
      },
      new Date("2026-12-30T12:00:00Z"),
    );

    expect(breakdown.inputRatePerM).toBe(0.25);
    expect(breakdown.outputRatePerM).toBe(1.5);
    expect(breakdown.estimatedCostUsd).toBeCloseTo(0.0009205, 6);
  });

  it("applies introductory rate for gemini-3.8-flash on 2026-12-31", () => {
    const rate = lookupModelPricing("gemini-3.8-flash", new Date("2026-12-31T18:00:00Z"));
    expect(rate.inputPerM).toBe(0.75);
    expect(rate.cachedInputPerM).toBe(0.075);
    expect(rate.outputPerM).toBe(3.75);
  });

  it("automatically switches gemini-3.8-flash to standard rate on 2027-01-01", () => {
    const rate = lookupModelPricing("gemini-3.8-flash", new Date("2027-01-01T00:00:01Z"));
    expect(rate.inputPerM).toBe(1.5);
    expect(rate.cachedInputPerM).toBe(0.15);
    expect(rate.outputPerM).toBe(7.5);
  });

  it("computes uncached + cached + output + thinking tokens accurately", () => {
    const breakdown = calculateUsageCost(
      "gemini-3.8-flash",
      {
        inputTokens: 1_000_000,
        cachedTokens: 200_000,
        outputTokens: 100_000,
        thinkingTokens: 100_000,
        outputIncludesThinking: false,
      },
      new Date("2026-12-30T12:00:00Z"),
    );

    // 800k uncached * 0.75 + 200k cached * 0.075 + 200k output/thinking * 3.75
    // = 0.60 + 0.015 + 0.75 = 1.365
    expect(breakdown.uncachedInputTokens).toBe(800_000);
    expect(breakdown.billableOutputTokens).toBe(200_000);
    expect(breakdown.totalTokens).toBe(1_200_000);
    expect(breakdown.estimatedCostUsd).toBe(1.365);
  });

  it("avoids double-counting thinking tokens when outputIncludesThinking=true", () => {
    const breakdown = calculateUsageCost(
      "gemini-3.5-flash-lite",
      {
        inputTokens: 1_000_000,
        outputTokens: 1_000_000,
        thinkingTokens: 250_000,
        outputIncludesThinking: true,
      },
      new Date("2027-01-02T00:00:00Z"),
    );

    // 1M input * $0.30 + 1M output * $2.50 = $2.80
    expect(breakdown.billableOutputTokens).toBe(1_000_000);
    expect(breakdown.estimatedCostUsd).toBe(2.8);
  });

  it("prices gemini-embedding-001 accurately", () => {
    const breakdown = calculateUsageCost(
      "models/gemini-embedding-001",
      { inputTokens: 100_000, outputTokens: 0 },
      new Date("2027-01-01T00:00:00Z"),
    );

    expect(breakdown.estimatedCostUsd).toBe(0.015);
  });

  it("throws when pricing is requested for an unknown model", () => {
    expect(() =>
      calculateUsageCost("unknown-model-xyz", { inputTokens: 100, outputTokens: 50 }),
    ).toThrow(/No pricing rate configured/);
  });
});
