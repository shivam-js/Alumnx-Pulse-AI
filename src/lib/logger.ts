type LogLevel = "debug" | "info" | "warn" | "error";

const SECRET_PATTERNS: RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /Bearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /x-goog-api-key["']?\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]+/gi,
  /https?:\/\/api\.alumnx\.com\/mcp\/[A-Za-z0-9_.-]+/gi,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  /\+?\d[\d\s\-()]{8,}\d/g,
];

export function redactSensitiveText(input: string): string {
  let output = input;
  for (const pattern of SECRET_PATTERNS) {
    output = output.replace(pattern, "[REDACTED]");
  }
  const gatewayKey = process.env.GEMINI_FDE_TALENT_HUNT_KEY?.trim();
  if (gatewayKey && gatewayKey.length >= 6) {
    output = output.split(gatewayKey).join("[REDACTED]");
  }
  const standardKey = process.env.GEMINI_API_KEY?.trim();
  if (standardKey && standardKey.length >= 6) {
    output = output.split(standardKey).join("[REDACTED]");
  }
  return output;
}

function sanitizeMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    const lower = key.toLowerCase();
    if (
      lower.includes("key") ||
      lower.includes("secret") ||
      lower.includes("token") ||
      lower.includes("password") ||
      lower.includes("authorization") ||
      lower.includes("header") ||
      lower.includes("mcpurl") ||
      lower.includes("resume")
    ) {
      clean[key] = "[REDACTED]";
      continue;
    }
    clean[key] = typeof value === "string" ? redactSensitiveText(value) : value;
  }
  return clean;
}

function emit(level: LogLevel, message: string, meta: Record<string, unknown> = {}) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    msg: redactSensitiveText(message),
    ...sanitizeMeta(meta),
  };
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => emit("debug", msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => emit("info", msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => emit("warn", msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => emit("error", msg, meta),
};
