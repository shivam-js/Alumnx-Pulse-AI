import { GoogleGenAI } from "@google/genai";
import { getServerEnv, resolveGeminiConfig, type GeminiProviderMode } from "@/lib/env";
import { calculateUsageCost, type CostBreakdown } from "./pricing";
import { logger, redactSensitiveText } from "@/lib/logger";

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
  provider: GeminiProviderMode;
  requestedModel: string;
  servedModel: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  latencyMs: number;
  status: "ok" | "error";
  cost: CostBreakdown;
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigError";
  }
}

export class GeminiPayloadLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiPayloadLimitError";
  }
}

interface CachedClientState {
  cacheKey: string;
  provider: GeminiProviderMode;
  client: GoogleGenAI;
}

let cachedClientState: CachedClientState | null = null;

/**
 * Single shared GoogleGenAI client for ALL generation & embedding calls.
 * - Uses official custom gateway `httpOptions.baseUrl` when GEMINI_PROVIDER=gateway.
 * - NEVER silently switches from the talent-hunt gateway to Google's standard endpoint.
 */
export function getGenAIClient(): GoogleGenAI {
  const cfg = resolveGeminiConfig(process.env);
  const cacheKey = `${cfg.provider}|${cfg.baseUrl ?? "standard"}|${cfg.apiKey.slice(0, 4)}:${cfg.apiKey.length}`;

  if (!cachedClientState || cachedClientState.cacheKey !== cacheKey) {
    const client =
      cfg.provider === "gateway"
        ? new GoogleGenAI({
            apiKey: cfg.apiKey,
            httpOptions: {
              baseUrl: cfg.baseUrl,
            },
          })
        : new GoogleGenAI({ apiKey: cfg.apiKey });

    cachedClientState = {
      cacheKey,
      provider: cfg.provider,
      client,
    };
  }

  return cachedClientState.client;
}

export function getActiveGeminiProvider(): GeminiProviderMode {
  return resolveGeminiConfig(process.env).provider;
}

export function resetGenAIClientCache(): void {
  cachedClientState = null;
  unsupportedModels.clear();
  rateLimitCooldownUntil = 0;
  recentRequestTimestamps.length = 0;
  activeConcurrency = 0;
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

export interface ErrorClassification {
  kind:
    | "transient"
    | "rate_limit"
    | "auth"
    | "model_unsupported"
    | "payload_too_large"
    | "bad_request";
  status?: number;
  reason: string;
}

function extractHttpStatus(err: unknown): number | undefined {
  const status = (err as { status?: number; code?: number } | undefined)?.status;
  if (typeof status === "number") return status;
  const msg = err instanceof Error ? err.message : "";
  const match = /\b(400|401|403|404|413|429|500|502|503|504)\b/.exec(msg);
  return match ? Number(match[1]) : undefined;
}

/**
 * Classifies Gemini errors so we ONLY fall back on transient / rate-limit / timeout
 * failures and NEVER silently mask credential errors or invalid schemas.
 */
export function classifyGeminiError(err: unknown): ErrorClassification {
  const status = extractHttpStatus(err);
  const rawMsg = err instanceof Error ? err.message : String(err ?? "unknown_error");
  const msg = redactSensitiveText(rawMsg);

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|invalid api key|unauthorized|permission_denied|unauthenticated|forbidden/i.test(
      msg,
    )
  ) {
    return { kind: "auth", status, reason: `auth_error_${status ?? "unknown"}` };
  }

  if (
    status === 404 ||
    /NOT_FOUND|model.*not found|is not supported|unsupported model|unknown model/i.test(msg)
  ) {
    return {
      kind: "model_unsupported",
      status,
      reason: `model_unsupported_${status ?? "404"}`,
    };
  }

  if (
    status === 413 ||
    /payload too large|request size|exceeds.*200|maximum.*size|token count exceeds/i.test(msg)
  ) {
    return {
      kind: "payload_too_large",
      status,
      reason: `payload_too_large_${status ?? "413"}`,
    };
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|rate limit|quota exceeded/i.test(msg)) {
    return { kind: "rate_limit", status: status ?? 429, reason: "http_429_rate_limit" };
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /UNAVAILABLE|high demand|overloaded|timeout|timed out|deadline/i.test(msg)
  ) {
    return {
      kind: "transient",
      status,
      reason: status ? `http_${status}_transient` : "transient_error",
    };
  }

  if (status === 400 || /INVALID_ARGUMENT|bad request/i.test(msg)) {
    return { kind: "bad_request", status: status ?? 400, reason: "http_400_bad_request" };
  }

  return { kind: "bad_request", status, reason: "non_transient_error" };
}

// --- Process-local gateway protections (30 RPM / bounded concurrency / cooldown) ---
const unsupportedModels = new Set<string>();
const recentRequestTimestamps: number[] = [];
let activeConcurrency = 0;
let rateLimitCooldownUntil = 0;

export function getUnsupportedModels(): string[] {
  return Array.from(unsupportedModels);
}

function pruneRpmWindow(now: number): void {
  const cutoff = now - 60_000;
  while (recentRequestTimestamps.length > 0 && (recentRequestTimestamps[0] ?? 0) < cutoff) {
    recentRequestTimestamps.shift();
  }
}

async function acquireGatewaySlot(maxRpm: number, maxConcurrent: number): Promise<void> {
  const maxWaitMs = 4000;
  const startedWait = Date.now();

  while (true) {
    const now = Date.now();
    if (rateLimitCooldownUntil > now) {
      const remaining = rateLimitCooldownUntil - now;
      if (now - startedWait + Math.min(remaining, 1500) <= maxWaitMs) {
        await new Promise((r) => setTimeout(r, Math.min(remaining, 500)));
        continue;
      }
      break;
    }

    pruneRpmWindow(now);
    const rpmOk = recentRequestTimestamps.length < maxRpm;
    const concurrencyOk = activeConcurrency < maxConcurrent;

    if (rpmOk && concurrencyOk) {
      recentRequestTimestamps.push(now);
      activeConcurrency += 1;
      return;
    }

    if (now - startedWait >= maxWaitMs) {
      throw Object.assign(
        new Error("Gateway rate limiter busy (local RPM/concurrency cap reached)."),
        { status: 429 },
      );
    }

    await new Promise((r) => setTimeout(r, 150));
  }

  activeConcurrency += 1;
  recentRequestTimestamps.push(Date.now());
}

function releaseGatewaySlot(): void {
  activeConcurrency = Math.max(0, activeConcurrency - 1);
}

/**
 * Parses verified fallback models from env (GEMINI_FALLBACK_MODELS).
 * No unverified model IDs are hardcoded into the enabled fallback chain!
 */
export function buildFallbackChain(
  primary: string,
  lite?: string,
  fallbackCsv?: string,
): string[] {
  const envFallbacks = (fallbackCsv ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const ordered = [primary, ...(lite ? [lite] : []), ...envFallbacks];
  return Array.from(new Set(ordered)).filter((m) => !unsupportedModels.has(m));
}

function estimatePayloadBytes(opts: Pick<GenerateTextOptions, "systemInstruction" | "contents">): number {
  return Buffer.byteLength(
    `${opts.systemInstruction ?? ""}\n${opts.contents}`,
    "utf8",
  );
}

function safeCost(
  modelId: string,
  tokens: Parameters<typeof calculateUsageCost>[1],
): CostBreakdown {
  try {
    return calculateUsageCost(modelId, tokens);
  } catch {
    // Unknown gateway model ID — record zeroed pricing rather than crashing billing.
    return {
      modelId,
      effectiveDate: new Date().toISOString().slice(0, 10),
      inputTokens: Math.max(0, Math.floor(tokens.inputTokens)),
      cachedTokens: Math.max(0, Math.floor(tokens.cachedTokens ?? 0)),
      uncachedInputTokens: Math.max(0, Math.floor(tokens.inputTokens - (tokens.cachedTokens ?? 0))),
      outputTokens: Math.max(0, Math.floor(tokens.outputTokens)),
      thinkingTokens: Math.max(0, Math.floor(tokens.thinkingTokens ?? 0)),
      billableOutputTokens: Math.max(0, Math.floor(tokens.outputTokens + (tokens.thinkingTokens ?? 0))),
      totalTokens: Math.max(0, Math.floor(tokens.inputTokens + tokens.outputTokens + (tokens.thinkingTokens ?? 0))),
      inputRatePerM: 0,
      cachedRatePerM: 0,
      outputRatePerM: 0,
      estimatedCostUsd: 0,
    };
  }
}

export interface RawGenerateResult {
  text?: string;
  usageMetadata?: {
    promptTokenCount?: number;
    cachedContentTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
  };
}

export interface GenerateRuntimeDeps {
  provider: GeminiProviderMode;
  primaryModel: string;
  liteModel: string;
  fallbackCsv: string;
  maxRpm: number;
  maxConcurrent: number;
  maxOutputTokensCap: number;
  maxRequestBytes: number;
  timeoutMs: number;
  invokeModel: (
    model: string,
    contents: string,
    config: Record<string, unknown>,
  ) => Promise<RawGenerateResult>;
}

function getDefaultRuntimeDeps(): GenerateRuntimeDeps {
  const env = getServerEnv();
  const cfg = resolveGeminiConfig(process.env);
  const client = getGenAIClient();

  return {
    provider: cfg.provider,
    primaryModel: env.GEMINI_PRIMARY_MODEL,
    liteModel: env.GEMINI_LITE_MODEL,
    fallbackCsv: env.GEMINI_FALLBACK_MODELS ?? "",
    maxRpm: env.GEMINI_MAX_RPM,
    maxConcurrent: env.GEMINI_MAX_CONCURRENT,
    maxOutputTokensCap: env.GEMINI_MAX_OUTPUT_TOKENS,
    maxRequestBytes: env.GEMINI_MAX_REQUEST_BYTES,
    timeoutMs: env.GEMINI_REQUEST_TIMEOUT_MS,
    invokeModel: (model, contents, config) =>
      client.models.generateContent({ model, contents, config }) as Promise<RawGenerateResult>,
  };
}

/**
 * Single gateway for ALL Gemini text/JSON generation calls.
 * - Single attempt per model (no aggressive within-model retry loops)
 * - Uses verified fallback chain even when callers supply an explicit `opts.model`
 * - Stops immediately on auth/config errors and marks unsupported models unavailable
 * - Enforces gateway caps: 200 KB request size, 4,096 max output tokens (incl. thinking), RPM & concurrency
 * - Records exact servedModel, fallbackUsed, and fallbackReason for transparent observability
 */
export async function generateWithTelemetry(
  opts: GenerateTextOptions,
  injectedDeps?: GenerateRuntimeDeps,
): Promise<{
  text: string;
  telemetry: TelemetryRecord;
}> {
  const deps = injectedDeps ?? getDefaultRuntimeDeps();

  const payloadBytes = estimatePayloadBytes(opts);
  if (payloadBytes > deps.maxRequestBytes) {
    throw new GeminiPayloadLimitError(
      `Request size (${payloadBytes} bytes) exceeds configured limit (${deps.maxRequestBytes} bytes).`,
    );
  }

  const requestedModel = opts.model ?? deps.primaryModel;
  const candidates = buildFallbackChain(
    requestedModel,
    deps.liteModel,
    deps.fallbackCsv,
  );

  if (candidates.length === 0) {
    throw new GeminiConfigError(
      "No compatible Gemini models remain available in the configured chain.",
    );
  }

  const clampedMaxOutputTokens = Math.min(
    opts.maxOutputTokens ?? 1024,
    deps.maxOutputTokensCap,
  );

  let lastError: unknown;
  let lastReason: string | undefined;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i]!;
    const startedAt = Date.now();
    let slotAcquired = false;

    try {
      await acquireGatewaySlot(deps.maxRpm, deps.maxConcurrent);
      slotAcquired = true;

      const config: Record<string, unknown> = {
        systemInstruction: opts.systemInstruction,
        temperature: opts.temperature ?? 0.2,
        maxOutputTokens: clampedMaxOutputTokens,
        responseMimeType: opts.responseMimeType,
      };

      if (opts.thinkingLevel) {
        const safeLevel =
          model === "gemini-4-hydrogen" && opts.thinkingLevel === "minimal"
            ? "low"
            : opts.thinkingLevel;
        config.thinkingConfig = { thinkingLevel: safeLevel };
      }

      let timeoutHandle: NodeJS.Timeout | undefined;
      const response = await Promise.race([
        deps.invokeModel(model, opts.contents, config),
        new Promise<never>((_, reject) => {
          timeoutHandle = setTimeout(
            () =>
              reject(
                Object.assign(new Error(`Gemini timeout on ${model} after ${deps.timeoutMs}ms`), {
                  status: 504,
                }),
              ),
            deps.timeoutMs,
          );
        }),
      ]).finally(() => {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      });

      const latencyMs = Date.now() - startedAt;
      const usage = response.usageMetadata;

      const cost = safeCost(model, {
        inputTokens: usage?.promptTokenCount ?? 0,
        cachedTokens: usage?.cachedContentTokenCount ?? 0,
        outputTokens: usage?.candidatesTokenCount ?? 0,
        thinkingTokens: usage?.thoughtsTokenCount ?? 0,
        outputIncludesThinking: false,
      });

      const telemetry: TelemetryRecord = {
        stage: opts.stage,
        provider: deps.provider,
        requestedModel,
        servedModel: model,
        fallbackUsed: i > 0,
        fallbackReason: i > 0 ? lastReason : undefined,
        latencyMs,
        status: "ok",
        cost,
      };

      opts.onTelemetry?.(telemetry);
      return { text: response.text ?? "", telemetry };
    } catch (err) {
      lastError = err;
      const latencyMs = Date.now() - startedAt;
      const classification = classifyGeminiError(err);
      lastReason = classification.reason;

      if (classification.kind === "rate_limit") {
        // Gentle cooldown so parallel bursts don't hammer the 30 RPM gateway.
        rateLimitCooldownUntil = Date.now() + 2000;
      }

      if (classification.kind === "model_unsupported") {
        unsupportedModels.add(model);
      }

      logger.warn("Gemini generation attempt failed", {
        stage: opts.stage,
        provider: deps.provider,
        model,
        kind: classification.kind,
        reason: classification.reason,
        latencyMs,
        error: err instanceof Error ? redactSensitiveText(err.message.slice(0, 200)) : "unknown_error",
      });

      // Stop immediately on auth/config/bad-request/payload errors — do NOT blindly cycle!
      if (
        classification.kind === "auth" ||
        classification.kind === "bad_request" ||
        classification.kind === "payload_too_large"
      ) {
        const cost = safeCost(model, { inputTokens: 0, outputTokens: 0 });
        opts.onTelemetry?.({
          stage: opts.stage,
          provider: deps.provider,
          requestedModel,
          servedModel: model,
          fallbackUsed: i > 0,
          fallbackReason: classification.reason,
          latencyMs,
          status: "error",
          cost,
        });
        if (classification.kind === "auth") {
          throw new GeminiConfigError(
            `Gemini authentication failed on provider "${deps.provider}". Check configured credentials.`,
          );
        }
        throw err;
      }

      // Otherwise (transient / rate_limit / model_unsupported): move to next candidate.
    } finally {
      if (slotAcquired) releaseGatewaySlot();
    }
  }

  const fallbackCost = safeCost(requestedModel, { inputTokens: 0, outputTokens: 0 });
  opts.onTelemetry?.({
    stage: opts.stage,
    provider: deps.provider,
    requestedModel,
    servedModel: requestedModel,
    fallbackUsed: candidates.length > 1,
    fallbackReason: lastReason,
    latencyMs: 0,
    status: "error",
    cost: fallbackCost,
  });

  throw lastError instanceof Error
    ? new Error(redactSensitiveText(lastError.message))
    : new Error("All configured Gemini models failed.");
}

/**
 * Single gateway for ALL Gemini embedding calls (768-dim for pgvector HNSW).
 * Always uses the shared client (respects GEMINI_API_BASE_URL when in gateway mode).
 */
export async function embedWithTelemetry(
  text: string,
  stage: UsageStage = "query_embedding",
  onTelemetry?: (record: TelemetryRecord) => void,
): Promise<{ embedding: number[]; telemetry: TelemetryRecord }> {
  const env = getServerEnv();
  const cfg = resolveGeminiConfig(process.env);
  const model = env.GEMINI_EMBEDDING_MODEL;
  const client = getGenAIClient();
  const startedAt = Date.now();

  const payloadBytes = Buffer.byteLength(text, "utf8");
  if (payloadBytes > env.GEMINI_MAX_REQUEST_BYTES) {
    throw new GeminiPayloadLimitError(
      `Embedding input (${payloadBytes} bytes) exceeds limit (${env.GEMINI_MAX_REQUEST_BYTES} bytes).`,
    );
  }

  await acquireGatewaySlot(env.GEMINI_MAX_RPM, env.GEMINI_MAX_CONCURRENT);
  try {
    const response = await client.models.embedContent({
      model,
      contents: text,
      config: { outputDimensionality: 768 },
    });

    const latencyMs = Date.now() - startedAt;
    const approxInputTokens = Math.max(1, Math.ceil(text.length / 4));
    const cost = safeCost(model, {
      inputTokens: approxInputTokens,
      outputTokens: 0,
    });

    const telemetry: TelemetryRecord = {
      stage,
      provider: cfg.provider,
      requestedModel: model,
      servedModel: model,
      fallbackUsed: false,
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
  } finally {
    releaseGatewaySlot();
  }
}
