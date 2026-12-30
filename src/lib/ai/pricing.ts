export interface PricingRate {
  modelId: string;
  effectiveFrom: string; // YYYY-MM-DD (inclusive, UTC)
  effectiveTo: string | null; // YYYY-MM-DD (inclusive, UTC) or null for open-ended
  inputPerM: number;
  cachedInputPerM: number;
  outputPerM: number; // Includes thinking tokens
  tier: "standard";
  note: string;
}

/**
 * Effective-dated Gemini Developer API pricing (USD per 1M tokens).
 * Source verified Dec 2026:
 * - gemini-3.1-flash-lite: $0.25 input / $0.025 cached / $1.50 output (most cost-efficient!)
 * - gemini-3.5-flash-lite: $0.30 input / $2.50 output
 * - gemini-3.8-flash: intro rate thru 2026-12-31, standard rate starting 2027-01-01
 * - gemini-4-hydrogen: $1.50 input / $7.50 output
 * - gemini-embedding-001: $0.15 input
 * - gemini-embedding-2: $0.20 text input
 */
export const DEFAULT_MODEL_PRICING: readonly PricingRate[] = [
  {
    modelId: "gemini-3.1-flash-lite",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 0.25,
    cachedInputPerM: 0.025,
    outputPerM: 1.5,
    tier: "standard",
    note: "Primary cost-efficient model for all generation, routing, extraction, rerank & sentiment stages",
  },
  {
    modelId: "gemini-3.8-flash",
    effectiveFrom: "2026-01-01",
    effectiveTo: "2026-12-31",
    inputPerM: 0.75,
    cachedInputPerM: 0.075,
    outputPerM: 3.75,
    tier: "standard",
    note: "Introductory pricing through December 31, 2026",
  },
  {
    modelId: "gemini-3.8-flash",
    effectiveFrom: "2027-01-01",
    effectiveTo: null,
    inputPerM: 1.5,
    cachedInputPerM: 0.15,
    outputPerM: 7.5,
    tier: "standard",
    note: "Standard pricing effective January 1, 2027",
  },
  {
    modelId: "gemini-3.6-flash",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 1.5,
    cachedInputPerM: 0.15,
    outputPerM: 7.5,
    tier: "standard",
    note: "Verified gateway Fallback 2 (requires thinkingLevel: minimal on low token caps)",
  },
  {
    modelId: "gemini-4-hydrogen",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 1.5,
    cachedInputPerM: 0.15,
    outputPerM: 7.5,
    tier: "standard",
    note: "Standard Gemini 4 Hydrogen pricing",
  },
  {
    modelId: "gemini-3.5-flash-lite",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 0.3,
    cachedInputPerM: 0.03,
    outputPerM: 2.5,
    tier: "standard",
    note: "Fastest low-cost routing and evaluation model",
  },
  {
    modelId: "gemini-embedding-001",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 0.15,
    cachedInputPerM: 0,
    outputPerM: 0,
    tier: "standard",
    note: "Text-only RAG embeddings",
  },
  {
    modelId: "gemini-embedding-2",
    effectiveFrom: "2026-01-01",
    effectiveTo: null,
    inputPerM: 0.2,
    cachedInputPerM: 0,
    outputPerM: 0,
    tier: "standard",
    note: "Multimodal embeddings (text pricing)",
  },
] as const;

export interface TokenCounts {
  inputTokens: number;
  cachedTokens?: number;
  outputTokens: number;
  thinkingTokens?: number;
  /**
   * Set to true ONLY if the provider's outputTokens already includes thinkingTokens.
   * Google Gemini's candidatesTokenCount excludes thoughtsTokenCount, so default is false.
   */
  outputIncludesThinking?: boolean;
}

export interface CostBreakdown {
  modelId: string;
  effectiveDate: string;
  inputTokens: number;
  cachedTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
  billableOutputTokens: number;
  totalTokens: number;
  inputRatePerM: number;
  cachedRatePerM: number;
  outputRatePerM: number;
  estimatedCostUsd: number;
}

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function lookupModelPricing(
  modelId: string,
  at: Date = new Date(),
  catalog: readonly PricingRate[] = DEFAULT_MODEL_PRICING,
): PricingRate {
  const normalized = modelId.replace(/^models\//, "");
  const dateStr = toIsoDate(at);

  const match = catalog.find((rate) => {
    if (rate.modelId !== normalized) return false;
    const afterStart = dateStr >= rate.effectiveFrom;
    const beforeEnd = rate.effectiveTo === null || dateStr <= rate.effectiveTo;
    return afterStart && beforeEnd;
  });

  if (match) return match;

  // Fallback to latest matching model rate if date precedes catalog start
  const candidates = catalog
    .filter((rate) => rate.modelId === normalized)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));

  if (candidates[0]) return candidates[0];

  throw new Error(`No pricing rate configured for model "${modelId}" on ${dateStr}.`);
}

export function calculateUsageCost(
  modelId: string,
  tokens: TokenCounts,
  at: Date = new Date(),
  catalog: readonly PricingRate[] = DEFAULT_MODEL_PRICING,
): CostBreakdown {
  const rate = lookupModelPricing(modelId, at, catalog);

  const inputTokens = Math.max(0, Math.floor(tokens.inputTokens));
  const cachedTokens = Math.min(inputTokens, Math.max(0, Math.floor(tokens.cachedTokens ?? 0)));
  const uncachedInputTokens = inputTokens - cachedTokens;
  const outputTokens = Math.max(0, Math.floor(tokens.outputTokens));
  const thinkingTokens = Math.max(0, Math.floor(tokens.thinkingTokens ?? 0));

  const billableOutputTokens = tokens.outputIncludesThinking
    ? outputTokens
    : outputTokens + thinkingTokens;

  const totalTokens = inputTokens + billableOutputTokens;

  const rawUsd =
    (uncachedInputTokens / 1_000_000) * rate.inputPerM +
    (cachedTokens / 1_000_000) * rate.cachedInputPerM +
    (billableOutputTokens / 1_000_000) * rate.outputPerM;

  // Round to 8 decimal places to match numeric(14, 8) DB precision
  const estimatedCostUsd = Number(rawUsd.toFixed(8));

  return {
    modelId: rate.modelId,
    effectiveDate: toIsoDate(at),
    inputTokens,
    cachedTokens,
    uncachedInputTokens,
    outputTokens,
    thinkingTokens,
    billableOutputTokens,
    totalTokens,
    inputRatePerM: rate.inputPerM,
    cachedRatePerM: rate.cachedInputPerM,
    outputRatePerM: rate.outputPerM,
    estimatedCostUsd,
  };
}
