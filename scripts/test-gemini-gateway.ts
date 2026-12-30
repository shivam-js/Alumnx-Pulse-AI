/**
 * Phase 2 — Official Alumnx FDE Talent Hunt Gemini Gateway Connectivity & Compatibility Test.
 *
 * Run locally (NEVER commits or prints API key):
 *   node --env-file=.env.local --import tsx scripts/test-gemini-gateway.ts
 *   node --env-file=.env.local --import tsx scripts/test-gemini-gateway.ts --matrix
 *   node --env-file=.env.local --import tsx scripts/test-gemini-gateway.ts --embeddings
 *   node --env-file=.env.local --import tsx scripts/test-gemini-gateway.ts --all
 */
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { resolveGeminiConfig } from "../src/lib/env";
import { redactSensitiveText } from "../src/lib/logger";

const CANDIDATE_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
  "gemini-4-hydrogen",
] as const;

const EMBEDDING_MODEL = "gemini-embedding-001";

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    dot += x * y;
    normA += x * x;
    normB += y * y;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function makeClient() {
  const cfg = resolveGeminiConfig(process.env);
  console.log(`Provider: ${cfg.provider}`);
  if (cfg.baseUrl) {
    console.log(`Base URL: ${cfg.baseUrl}`);
  }
  console.log("API key: [PRESENT — REDACTED]");

  const client =
    cfg.provider === "gateway"
      ? new GoogleGenAI({
          apiKey: cfg.apiKey,
          httpOptions: { baseUrl: cfg.baseUrl },
        })
      : new GoogleGenAI({ apiKey: cfg.apiKey });

  return { client, cfg };
}

async function testConnectivity(client: GoogleGenAI, model: string) {
  console.log(`\n=== Minimal Connectivity Test (${model}) ===`);
  const started = Date.now();
  try {
    const res = await client.models.generateContent({
      model,
      contents: "Reply with exactly: ALUMNX_GATEWAY_CONNECTED",
      config: { temperature: 0, maxOutputTokens: 64 },
    });
    const latencyMs = Date.now() - started;
    const text = (res.text ?? "").trim();
    const ok = text === "ALUMNX_GATEWAY_CONNECTED";
    console.log(
      JSON.stringify({
        model,
        status: ok ? "PASS" : "UNEXPECTED_OUTPUT",
        latencyMs,
        output: text.slice(0, 80),
        usage: {
          input: res.usageMetadata?.promptTokenCount ?? null,
          output: res.usageMetadata?.candidatesTokenCount ?? null,
          thinking:
            (res.usageMetadata as { thoughtsTokenCount?: number } | undefined)
              ?.thoughtsTokenCount ?? null,
        },
      }),
    );
    return ok;
  } catch (err) {
    const latencyMs = Date.now() - started;
    console.log(
      JSON.stringify({
        model,
        status: "FAIL",
        latencyMs,
        httpStatus: (err as { status?: number } | undefined)?.status ?? null,
        error: err instanceof Error ? redactSensitiveText(err.message.slice(0, 240)) : "unknown",
      }),
    );
    return false;
  }
}

async function testModelMatrix(client: GoogleGenAI) {
  console.log("\n=== Model Compatibility Matrix (low token budget) ===");
  for (const model of CANDIDATE_MODELS) {
    const started = Date.now();
    try {
      // Single compact call verifying generation + systemInstruction + JSON output together
      const res = await client.models.generateContent({
        model,
        contents: 'Return JSON for 2+2 and repeat keyword "OK".',
        config: {
          systemInstruction:
            'Strict JSON mode. Respond ONLY with {"sum":4,"keyword":"OK"}. No prose.',
          temperature: 0,
          maxOutputTokens: 120,
          responseMimeType: "application/json",
        },
      });
      const latencyMs = Date.now() - started;
      const raw = (res.text ?? "").trim();
      let jsonOk = false;
      try {
        const parsed = JSON.parse(raw) as { sum?: number; keyword?: string };
        jsonOk = parsed.sum === 4 && parsed.keyword === "OK";
      } catch {
        jsonOk = false;
      }

      console.log(
        JSON.stringify({
          model,
          status: jsonOk ? "PASS" : "PARTIAL",
          jsonAndSysInst: jsonOk,
          latencyMs,
          raw: raw.slice(0, 120),
          usage: {
            input: res.usageMetadata?.promptTokenCount ?? null,
            output: res.usageMetadata?.candidatesTokenCount ?? null,
            thinking:
              (res.usageMetadata as { thoughtsTokenCount?: number } | undefined)
                ?.thoughtsTokenCount ?? null,
          },
        }),
      );
    } catch (err) {
      const latencyMs = Date.now() - started;
      console.log(
        JSON.stringify({
          model,
          status: "FAIL",
          httpStatus: (err as { status?: number } | undefined)?.status ?? null,
          latencyMs,
          error: err instanceof Error ? redactSensitiveText(err.message.slice(0, 240)) : "unknown",
        }),
      );
    }
    // Gentle pause to respect 30 RPM gateway cap
    await new Promise((r) => setTimeout(r, 800));
  }
}

async function testEmbeddings(client: GoogleGenAI) {
  console.log(`\n=== Embedding Compatibility Test (${EMBEDDING_MODEL}, 768-dim) ===`);
  const texts = [
    "Alumnx AI Labs offers AI-focused learning programmes.",
    "Students can explore career opportunities through job matching.",
  ];
  const vectors: number[][] = [];

  for (let i = 0; i < texts.length; i++) {
    const started = Date.now();
    try {
      const res = await client.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: texts[i]!,
        config: { outputDimensionality: 768 },
      });
      const latencyMs = Date.now() - started;
      const values = res.embeddings?.[0]?.values ?? [];
      const allFinite = values.length > 0 && values.every((n) => typeof n === "number" && Number.isFinite(n));
      vectors.push(values);
      console.log(
        JSON.stringify({
          index: i + 1,
          model: EMBEDDING_MODEL,
          status: values.length === 768 && allFinite ? "PASS" : "FAIL",
          dim: values.length,
          allFinite,
          latencyMs,
        }),
      );
    } catch (err) {
      const latencyMs = Date.now() - started;
      console.log(
        JSON.stringify({
          index: i + 1,
          model: EMBEDDING_MODEL,
          status: "FAIL",
          httpStatus: (err as { status?: number } | undefined)?.status ?? null,
          latencyMs,
          error: err instanceof Error ? redactSensitiveText(err.message.slice(0, 240)) : "unknown",
        }),
      );
    }
  }

  if (vectors.length === 2 && vectors[0]!.length === vectors[1]!.length) {
    console.log(
      JSON.stringify({
        cosineSimilarity: Number(cosineSimilarity(vectors[0]!, vectors[1]!).toFixed(4)),
        sameDimension: true,
      }),
    );
  }
}

async function testThinkingModels(client: GoogleGenAI) {
  console.log("\n=== Thinking-Model JSON Retest (explicit thinkingLevel + safe budget) ===");
  const targets = [
    { model: "gemini-3.6-flash", thinkingLevel: ThinkingLevel.MINIMAL, maxOutputTokens: 512 },
    { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, maxOutputTokens: 768 },
  ] as const;

  for (const target of targets) {
    const started = Date.now();
    try {
      const res = await client.models.generateContent({
        model: target.model,
        contents: 'Return JSON for 2+2 and repeat keyword "OK".',
        config: {
          systemInstruction:
            'Strict JSON mode. Respond ONLY with {"sum":4,"keyword":"OK"}. No prose.',
          temperature: 0,
          maxOutputTokens: target.maxOutputTokens,
          responseMimeType: "application/json",
          thinkingConfig: { thinkingLevel: target.thinkingLevel },
        },
      });
      const latencyMs = Date.now() - started;
      const raw = (res.text ?? "").trim();
      let jsonOk = false;
      try {
        const parsed = JSON.parse(raw) as { sum?: number; keyword?: string };
        jsonOk = parsed.sum === 4 && parsed.keyword === "OK";
      } catch {
        jsonOk = false;
      }
      console.log(
        JSON.stringify({
          model: target.model,
          thinkingLevel: target.thinkingLevel,
          maxOutputTokens: target.maxOutputTokens,
          status: jsonOk ? "PASS" : "PARTIAL",
          jsonAndSysInst: jsonOk,
          latencyMs,
          raw: raw.slice(0, 120),
          usage: {
            input: res.usageMetadata?.promptTokenCount ?? null,
            output: res.usageMetadata?.candidatesTokenCount ?? null,
            thinking:
              (res.usageMetadata as { thoughtsTokenCount?: number } | undefined)
                ?.thoughtsTokenCount ?? null,
          },
        }),
      );
    } catch (err) {
      console.log(
        JSON.stringify({
          model: target.model,
          status: "FAIL",
          latencyMs: Date.now() - started,
          httpStatus: (err as { status?: number } | undefined)?.status ?? null,
          error: err instanceof Error ? redactSensitiveText(err.message.slice(0, 240)) : "unknown",
        }),
      );
    }
    await new Promise((r) => setTimeout(r, 800));
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const runAll = args.has("--all");
  const { client } = makeClient();

  if (runAll || (!args.has("--matrix") && !args.has("--embeddings") && !args.has("--thinking-retest"))) {
    await testConnectivity(client, "gemini-3.5-flash-lite");
  }
  if (runAll || args.has("--matrix")) {
    await testModelMatrix(client);
  }
  if (args.has("--thinking-retest")) {
    await testThinkingModels(client);
  }
  if (runAll || args.has("--embeddings")) {
    await testEmbeddings(client);
  }
}

main().catch((err) => {
  console.error(
    "Gateway test failed:",
    err instanceof Error ? redactSensitiveText(err.message) : "unknown_error",
  );
  process.exit(1);
});
