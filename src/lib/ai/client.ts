import { GoogleGenAI } from "@google/genai";
import { getServerEnv } from "@/lib/env";
import { calculateUsageCost, type CostBreakdown } from "./pricing";
import { logger } from "@/lib/logger";

export type UsageStage =
  | "intent_classification"
  | "query_rewrite"
  | "query_embedding"
  | "kb_generation"
  | "resume_extraction"
  | "job_reranking"
  | "resume_followup"
  | "question_category"
  | "sentiment_eval"
  | "conversation_summary";

export interface TelemetryRecord {
  stage: UsageStage;
  latencyMs: number;
  status: "ok" | "error";
  cost: CostBreakdown;
}

let cachedClient: GoogleGenAI | null = null;

export function getGenAIClient(): GoogleGenAI {
  if (!cachedClient) {
    const env = getServerEnv();
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

export interface GenerateTextOptions {
  stage: UsageStage;
  model?: string;
  systemInstruction?: string;
  contents: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: "text/plain" | "application/json";
  thinkingLevel?: "minimal" | "low" | "medium" | "high";
  onTelemetry?: (record: TelemetryRecord) => void;
}

function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number } | undefined)?.status;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = err instanceof Error ? err.message : "";
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(msg);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildFallbackChain(primary: string, lite: string): string[] {
  const ordered = [primary, lite, "gemini-3.5-flash-lite", "gemini-4-hydrogen"];
  return Array.from(new Set(ordered.filter(Boolean)));
}

/**
 * Single gateway for ALL Gemini text/JSON generation calls.
 * - Single attempt per model (maxAttempts = 1; no within-model retry/backoff loop) with 11s timeout
 * - Immediate fallback across [primary, lite, gemini-3.5-flash-lite, gemini-4-hydrogen]
 *   on transient HTTP 429/500/502/503/504 errors or overload/quota messages
 * - Records the EXACT model that actually served the request for 100% accurate USD cost math
 */
export async function generateWithTelemetry(opts: GenerateTextOptions): Promise<{
  text: string;
  telemetry: TelemetryRecord;
}> {
  const env = getServerEnv();
  const requestedModel = opts.model ?? env.GEMINI_PRIMARY_MODEL;
  const candidates = opts.model
    ? [opts.model, env.GEMINI_LITE_MODEL].filter((v, i, a) => a.indexOf(v) === i)
    : buildFallbackChain(requestedModel, env.GEMINI_LITE_MODEL);

  const client = getGenAIClient();
  let lastError: unknown;

  for (const model of candidates) {
    const maxAttempts = 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const startedAt = Date.now();
      try {
        const config: Record<string, unknown> = {
          systemInstruction: opts.systemInstruction,
          temperature: opts.temperature ?? 0.2,
          maxOutputTokens: opts.maxOutputTokens ?? 1024,
          responseMimeType: opts.responseMimeType,
        };

        if (opts.thinkingLevel) {
          // gemini-3.1-flash-lite / gemini-3.5-flash-lite support minimal/low/medium/high; gemini-4-hydrogen uses low+
          const safeLevel =
            model === "gemini-4-hydrogen" && opts.thinkingLevel === "minimal"
              ? "low"
              : opts.thinkingLevel;
          config.thinkingConfig = { thinkingLevel: safeLevel };
        }

        let timeoutHandle: NodeJS.Timeout | undefined;
        const response = await Promise.race([
          client.models.generateContent({
            model,
            contents: opts.contents,
            config,
          }),
          new Promise<never>((_, reject) => {
            timeoutHandle = setTimeout(
              () => reject(Object.assign(new Error(`Gemini timeout on ${model}`), { status: 504 })),
              11000,
            );
          }),
        ]).finally(() => {
          if (timeoutHandle) clearTimeout(timeoutHandle);
        });

        const latencyMs = Date.now() - startedAt;
        const usage = response.usageMetadata;

        const cost = calculateUsageCost(model, {
          inputTokens: usage?.promptTokenCount ?? 0,
          cachedTokens: usage?.cachedContentTokenCount ?? 0,
          outputTokens: usage?.candidatesTokenCount ?? 0,
          thinkingTokens:
            (usage as { thoughtsTokenCount?: number } | undefined)?.thoughtsTokenCount ?? 0,
          outputIncludesThinking: false,
        });

        const telemetry: TelemetryRecord = {
          stage: opts.stage,
          latencyMs,
          status: "ok",
          cost,
        };

        opts.onTelemetry?.(telemetry);
        return { text: response.text ?? "", telemetry };
      } catch (err) {
        lastError = err;
        const latencyMs = Date.now() - startedAt;
        const transient = isTransientError(err);

        logger.warn("Gemini generation attempt failed", {
          stage: opts.stage,
          model,
          attempt,
          transient,
          latencyMs,
          error: err instanceof Error ? err.message.slice(0, 200) : "unknown_error",
        });

        if (!transient) {
          const cost = calculateUsageCost(model, { inputTokens: 0, outputTokens: 0 });
          opts.onTelemetry?.({ stage: opts.stage, latencyMs, status: "error", cost });
          throw err;
        }

        if (attempt < maxAttempts) {
          await sleep(600 * attempt);
        }
      }
    }
  }

  const fallbackCost = calculateUsageCost(requestedModel, { inputTokens: 0, outputTokens: 0 });
  opts.onTelemetry?.({
    stage: opts.stage,
    latencyMs: 0,
    status: "error",
    cost: fallbackCost,
  });
  throw lastError instanceof Error
    ? lastError
    : new Error("All Gemini model fallbacks failed.");
}

/**
 * Single gateway for ALL Gemini embedding calls (768-dim for pgvector HNSW).
 */
export async function embedWithTelemetry(
  text: string,
  stage: UsageStage = "query_embedding",
  onTelemetry?: (record: TelemetryRecord) => void,
): Promise<{ embedding: number[]; telemetry: TelemetryRecord }> {
  const env = getServerEnv();
  const model = env.GEMINI_EMBEDDING_MODEL;
  const client = getGenAIClient();
  const startedAt = Date.now();

  const response = await client.models.embedContent({
    model,
    contents: text,
    config: { outputDimensionality: 768 },
  });

  const latencyMs = Date.now() - startedAt;
  const approxInputTokens = Math.max(1, Math.ceil(text.length / 4));
  const cost = calculateUsageCost(model, {
    inputTokens: approxInputTokens,
    outputTokens: 0,
  });

  const telemetry: TelemetryRecord = {
    stage,
    latencyMs,
    status: "ok",
    cost,
  };
  onTelemetry?.(telemetry);

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length === 0) {
    throw new Error("Embedding API returned empty vector.");
  }

  return { embedding: values, telemetry };
}
