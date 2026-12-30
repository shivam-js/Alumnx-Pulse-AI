import { z } from "zod";

export const OFFICIAL_GATEWAY_BASE_URL =
  "https://fde-talent-hunt-geminikeys.onrender.com";

export type GeminiProviderMode = "gateway" | "standard";

const httpsUrlSchema = z
  .string()
  .url("GEMINI_API_BASE_URL must be a valid URL")
  .refine((val) => val.startsWith("https://"), "GEMINI_API_BASE_URL must use HTTPS");

const serverEnvSchema = z.object({
  GEMINI_PROVIDER: z.enum(["gateway", "standard"]).optional(),
  GEMINI_FDE_TALENT_HUNT_KEY: z.string().min(1).optional(),
  GEMINI_API_BASE_URL: httpsUrlSchema.default(OFFICIAL_GATEWAY_BASE_URL),
  // Optional: used ONLY when GEMINI_PROVIDER=standard is explicitly configured.
  GEMINI_API_KEY: z.string().min(1).optional(),
  // Official organiser-recommended starting model.
  GEMINI_PRIMARY_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_LITE_MODEL: z.string().min(1).default("gemini-3.5-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.string().min(1).default("gemini-embedding-001"),
  // Comma-separated verified fallback model IDs (populated after compatibility testing).
  GEMINI_FALLBACK_MODELS: z.string().optional(),
  GEMINI_THINKING_LEVEL: z.enum(["minimal", "low", "medium", "high"]).default("minimal"),
  // Official gateway safety limits (configurable for standard/future tiers).
  GEMINI_MAX_RPM: z.coerce.number().int().positive().max(1000).default(30),
  GEMINI_MAX_CONCURRENT: z.coerce.number().int().positive().max(20).default(3),
  GEMINI_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().max(8192).default(4096),
  GEMINI_MAX_REQUEST_BYTES: z.coerce.number().int().positive().max(10_000_000).default(200_000),
  GEMINI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(60000).default(15000),

  ALUMNX_MCP_URL: z
    .string()
    .url("ALUMNX_MCP_URL must be a valid URL")
    .refine((val) => val.startsWith("https://"), "ALUMNX_MCP_URL must use HTTPS"),
  MCP_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(10000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters long"),
  MAX_RESUME_SIZE_MB: z.coerce.number().positive().max(10).default(5),
  RAG_MIN_COSINE_SIMILARITY: z.coerce.number().min(0).max(1).default(0.58),
  RAG_TOP_K: z.coerce.number().int().min(1).max(15).default(5),
  CONVERSATION_MEMORY_WINDOW: z.coerce.number().int().min(2).max(30).default(10),
  CHAT_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(20),
  RESUME_RATE_LIMIT_PER_10MIN: z.coerce.number().int().positive().default(5),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export interface ResolvedGeminiConfig {
  provider: GeminiProviderMode;
  apiKey: string;
  baseUrl?: string;
}

/**
 * Resolves the active Gemini provider with STRICT key separation.
 * - Never silently falls back from the talent-hunt gateway to GEMINI_API_KEY
 *   or to the standard Google endpoint.
 */
export function resolveGeminiConfig(
  rawEnv: Record<string, string | undefined> = process.env,
): ResolvedGeminiConfig {
  const provider: GeminiProviderMode =
    rawEnv.GEMINI_PROVIDER === "standard" ? "standard" : "gateway";

  if (provider === "gateway") {
    const apiKey = rawEnv.GEMINI_FDE_TALENT_HUNT_KEY?.trim() ?? "";
    const baseUrl = (rawEnv.GEMINI_API_BASE_URL?.trim() || OFFICIAL_GATEWAY_BASE_URL).replace(
      /\/+$/,
      "",
    );

    if (apiKey.length < 8) {
      throw new Error(
        "Gemini gateway configuration error: GEMINI_FDE_TALENT_HUNT_KEY is required when GEMINI_PROVIDER=gateway (refusing to fall back to GEMINI_API_KEY).",
      );
    }
    const parsedUrl = httpsUrlSchema.safeParse(baseUrl);
    if (!parsedUrl.success) {
      throw new Error(
        "Gemini gateway configuration error: GEMINI_API_BASE_URL must be a valid https:// URL.",
      );
    }

    return {
      provider: "gateway",
      apiKey,
      baseUrl: parsedUrl.data,
    };
  }

  const standardKey = rawEnv.GEMINI_API_KEY?.trim() ?? "";
  if (standardKey.length < 10) {
    throw new Error(
      "Gemini standard configuration error: GEMINI_API_KEY is required when GEMINI_PROVIDER=standard.",
    );
  }
  return {
    provider: "standard",
    apiKey: standardKey,
  };
}

let cachedEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("SECURITY VIOLATION: getServerEnv() called in browser context.");
  }
  if (!cachedEnv) {
    const parsed = serverEnvSchema.safeParse(process.env);
    if (!parsed.success) {
      const missingKeys = parsed.error.issues.map((issue) => issue.path.join("."));
      throw new Error(
        `Invalid server environment configuration. Check keys: ${missingKeys.join(", ")}`,
      );
    }
    // Validate active Gemini provider eagerly (throws without leaking secrets).
    resolveGeminiConfig(process.env);
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetEnvCacheForTests(): void {
  cachedEnv = null;
}

export function getHealthEnvFlags(
  rawEnv: Record<string, string | undefined> = process.env,
) {
  const provider: GeminiProviderMode =
    rawEnv.GEMINI_PROVIDER === "standard" ? "standard" : "gateway";
  const baseUrl = rawEnv.GEMINI_API_BASE_URL?.trim() || OFFICIAL_GATEWAY_BASE_URL;
  const geminiGatewayBaseConfigured = baseUrl.startsWith("https://");
  const geminiConfigured =
    provider === "gateway"
      ? Boolean(rawEnv.GEMINI_FDE_TALENT_HUNT_KEY?.trim()) && geminiGatewayBaseConfigured
      : Boolean(rawEnv.GEMINI_API_KEY?.trim());

  return {
    geminiProvider: provider,
    geminiConfigured,
    geminiGatewayBaseConfigured: provider === "gateway" ? geminiGatewayBaseConfigured : false,
    mcpConfigured: Boolean(
      rawEnv.ALUMNX_MCP_URL && rawEnv.ALUMNX_MCP_URL.startsWith("https://"),
    ),
    databaseConfigured: Boolean(rawEnv.DATABASE_URL),
    sessionSecretConfigured: Boolean(
      rawEnv.SESSION_SECRET && rawEnv.SESSION_SECRET.length >= 32,
    ),
  };
}
