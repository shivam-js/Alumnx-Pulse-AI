import { z } from "zod";

const serverEnvSchema = z.object({
  GEMINI_API_KEY: z.string().min(10, "GEMINI_API_KEY is required"),
  GEMINI_PRIMARY_MODEL: z.string().default("gemini-3.1-flash-lite"),
  GEMINI_LITE_MODEL: z.string().default("gemini-3.1-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GEMINI_THINKING_LEVEL: z.enum(["minimal", "low", "medium", "high"]).default("low"),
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
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function getHealthEnvFlags() {
  return {
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    mcpConfigured: Boolean(
      process.env.ALUMNX_MCP_URL && process.env.ALUMNX_MCP_URL.startsWith("https://"),
    ),
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    sessionSecretConfigured: Boolean(
      process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 32,
    ),
  };
}
