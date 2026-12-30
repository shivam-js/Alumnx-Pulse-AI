import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GeminiConfigError,
  GeminiPayloadLimitError,
  generateWithTelemetry,
  getUnsupportedModels,
  resetGenAIClientCache,
  type GenerateRuntimeDeps,
  type TelemetryRecord,
} from "../src/lib/ai/client";

function makeDeps(
  invokeModel: GenerateRuntimeDeps["invokeModel"],
  overrides: Partial<GenerateRuntimeDeps> = {},
): GenerateRuntimeDeps {
  return {
    provider: "gateway",
    primaryModel: "gemini-3.5-flash-lite",
    liteModel: "gemini-3.5-flash-lite",
    fallbackCsv: "gemini-3.1-flash-lite,gemini-4-hydrogen",
    maxRpm: 30,
    maxConcurrent: 3,
    maxOutputTokensCap: 4096,
    maxRequestBytes: 200_000,
    timeoutMs: 1000,
    invokeModel,
    ...overrides,
  };
}

describe("Gemini gateway fallback & safety guardrails (Scenarios A–G)", () => {
  beforeEach(() => {
    resetGenAIClientCache();
  });

  it("Scenario A: primary succeeds with zero fallback calls", async () => {
    const invoke = vi.fn(async (model: string) => ({
      text: `ok:${model}`,
      usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 5 },
    }));
    const events: TelemetryRecord[] = [];
    const res = await generateWithTelemetry(
      { stage: "kb_generation", contents: "hi", onTelemetry: (t) => events.push(t) },
      makeDeps(invoke),
    );
    expect(res.text).toBe("ok:gemini-3.5-flash-lite");
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(events[0]?.servedModel).toBe("gemini-3.5-flash-lite");
    expect(events[0]?.fallbackUsed).toBe(false);
    expect(events[0]?.provider).toBe("gateway");
  });

  it("Scenario B: primary returns 429, first fallback succeeds & records actual served model", async () => {
    const invoke = vi.fn(async (model: string) => {
      if (model === "gemini-3.5-flash-lite") {
        throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
      }
      return {
        text: `fallback:${model}`,
        usageMetadata: { promptTokenCount: 30, candidatesTokenCount: 10 },
      };
    });
    const res = await generateWithTelemetry(
      { stage: "kb_generation", contents: "hello" },
      makeDeps(invoke, { maxRpm: 30 }),
    );
    expect(res.text).toBe("fallback:gemini-3.1-flash-lite");
    expect(res.telemetry.requestedModel).toBe("gemini-3.5-flash-lite");
    expect(res.telemetry.servedModel).toBe("gemini-3.1-flash-lite");
    expect(res.telemetry.fallbackUsed).toBe(true);
    expect(res.telemetry.fallbackReason).toBe("http_429_rate_limit");
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it("Scenario C: primary & first fallback return 503, second fallback succeeds", async () => {
    const invoke = vi.fn(async (model: string) => {
      if (model !== "gemini-4-hydrogen") {
        throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
      }
      return {
        text: "hydrogen-saved-the-day",
        usageMetadata: { promptTokenCount: 15, candidatesTokenCount: 8 },
      };
    });
    const res = await generateWithTelemetry(
      { stage: "kb_generation", contents: "test" },
      makeDeps(invoke),
    );
    expect(res.text).toBe("hydrogen-saved-the-day");
    expect(res.telemetry.servedModel).toBe("gemini-4-hydrogen");
    expect(res.telemetry.fallbackUsed).toBe(true);
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it("Scenario D: all models fail -> controlled error, never fabricated answer", async () => {
    const invoke = vi.fn(async () => {
      throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
    });
    const events: TelemetryRecord[] = [];
    await expect(
      generateWithTelemetry(
        { stage: "kb_generation", contents: "test", onTelemetry: (t) => events.push(t) },
        makeDeps(invoke),
      ),
    ).rejects.toThrow(/503/);
    expect(invoke).toHaveBeenCalledTimes(3);
    expect(events[0]?.status).toBe("error");
  });

  it("Scenario E: invalid credentials stop immediately (no blind cycling)", async () => {
    const invoke = vi.fn(async () => {
      throw Object.assign(new Error("401 API_KEY_INVALID"), { status: 401 });
    });
    await expect(
      generateWithTelemetry({ stage: "kb_generation", contents: "test" }, makeDeps(invoke)),
    ).rejects.toBeInstanceOf(GeminiConfigError);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("Scenario F: unsupported model is marked unavailable and skipped on next call", async () => {
    const invoke = vi.fn(async (model: string) => {
      if (model === "gemini-3.5-flash-lite") {
        throw Object.assign(new Error("404 model not found"), { status: 404 });
      }
      return { text: `ok:${model}`, usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } };
    });
    const deps = makeDeps(invoke);
    const first = await generateWithTelemetry({ stage: "kb_generation", contents: "one" }, deps);
    expect(first.telemetry.servedModel).toBe("gemini-3.1-flash-lite");
    expect(getUnsupportedModels()).toContain("gemini-3.5-flash-lite");

    invoke.mockClear();
    const second = await generateWithTelemetry({ stage: "kb_generation", contents: "two" }, deps);
    expect(second.telemetry.servedModel).toBe("gemini-3.1-flash-lite");
    expect(invoke).toHaveBeenCalledTimes(1); // skipped marked-unsupported primary!
  });

  it("Scenario G: primary timeout triggers fallback cleanly", async () => {
    const invoke = vi.fn(async (model: string) => {
      if (model === "gemini-3.5-flash-lite") {
        await new Promise((r) => setTimeout(r, 250));
        return { text: "too-late" };
      }
      return { text: "fast-fallback", usageMetadata: { promptTokenCount: 8, candidatesTokenCount: 3 } };
    });
    const res = await generateWithTelemetry(
      { stage: "kb_generation", contents: "ping" },
      makeDeps(invoke, { timeoutMs: 80 }),
    );
    expect(res.text).toBe("fast-fallback");
    expect(res.telemetry.servedModel).toBe("gemini-3.1-flash-lite");
    expect(res.telemetry.fallbackReason).toBe("http_504_transient");
  });

  it("preserves full fallback chain even when caller passes explicit opts.model", async () => {
    const invoke = vi.fn(async (model: string) => {
      if (model !== "gemini-4-hydrogen") {
        throw Object.assign(new Error("503 overload"), { status: 503 });
      }
      return { text: "ok-override-fallback" };
    });
    const res = await generateWithTelemetry(
      { stage: "intent_classification", model: "gemini-3.5-flash-lite", contents: "route me" },
      makeDeps(invoke),
    );
    expect(res.text).toBe("ok-override-fallback");
    expect(invoke).toHaveBeenCalledTimes(3);
  });

  it("enforces 200 KB request payload limit before invoking gateway", async () => {
    const invoke = vi.fn(async () => ({ text: "nope" }));
    await expect(
      generateWithTelemetry(
        { stage: "kb_generation", contents: "a".repeat(210_000) },
        makeDeps(invoke),
      ),
    ).rejects.toBeInstanceOf(GeminiPayloadLimitError);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("clamps maxOutputTokens to gateway cap (4,096)", async () => {
    let seenMax: unknown;
    const invoke = vi.fn(async (_m: string, _c: string, cfg: Record<string, unknown>) => {
      seenMax = cfg.maxOutputTokens;
      return { text: "ok" };
    });
    await generateWithTelemetry(
      { stage: "kb_generation", contents: "hi", maxOutputTokens: 9999 },
      makeDeps(invoke, { maxOutputTokensCap: 4096 }),
    );
    expect(seenMax).toBe(4096);
  });
});
