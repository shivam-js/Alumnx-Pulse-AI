/**
 * Safe local check for the official Alumnx FDE Talent Hunt Gemini gateway usage endpoint.
 * Usage:
 *   node --env-file=.env.local --import tsx scripts/check-gemini-credit.ts
 * NEVER prints the API key or authorization headers.
 */
import { resolveGeminiConfig } from "../src/lib/env";
import { redactSensitiveText } from "../src/lib/logger";

async function main() {
  const cfg = resolveGeminiConfig({
    ...process.env,
    GEMINI_PROVIDER: "gateway",
  });

  const url = `${cfg.baseUrl}/v1/usage`;
  const started = Date.now();

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "x-goog-api-key": cfg.apiKey,
      Accept: "application/json",
    },
  });

  const latencyMs = Date.now() - started;
  const rawBody = await res.text();
  const safeBody = redactSensitiveText(rawBody);

  console.log(
    JSON.stringify(
      {
        endpoint: url,
        httpStatus: res.status,
        ok: res.ok,
        latencyMs,
        response: (() => {
          try {
            return JSON.parse(safeBody);
          } catch {
            return safeBody.slice(0, 500);
          }
        })(),
      },
      null,
      2,
    ),
  );

  if (!res.ok) process.exit(1);
}

main().catch((err) => {
  console.error(
    "Usage check failed:",
    err instanceof Error ? redactSensitiveText(err.message) : "unknown_error",
  );
  process.exit(1);
});
