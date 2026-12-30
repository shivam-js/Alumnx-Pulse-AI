import { describe, expect, it } from "vitest";
import {
  getHealthEnvFlags,
  OFFICIAL_GATEWAY_BASE_URL,
  resolveGeminiConfig,
} from "../src/lib/env";
import { redactSensitiveText } from "../src/lib/logger";

describe("Gemini gateway configuration & key separation", () => {
  it("defaults to official talent-hunt gateway when GEMINI_PROVIDER is omitted", () => {
    const cfg = resolveGeminiConfig({
      GEMINI_FDE_TALENT_HUNT_KEY: "th_test_dummy_key_12345",
      GEMINI_API_BASE_URL: OFFICIAL_GATEWAY_BASE_URL,
    });
    expect(cfg.provider).toBe("gateway");
    expect(cfg.baseUrl).toBe(OFFICIAL_GATEWAY_BASE_URL);
    expect(cfg.apiKey).toBe("th_test_dummy_key_12345");
  });

  it("refuses to silently fall back to GEMINI_API_KEY in gateway mode", () => {
    expect(() =>
      resolveGeminiConfig({
        GEMINI_PROVIDER: "gateway",
        GEMINI_API_KEY: "AIza_personal_dummy_key_123456",
        GEMINI_API_BASE_URL: OFFICIAL_GATEWAY_BASE_URL,
      }),
    ).toThrow(/GEMINI_FDE_TALENT_HUNT_KEY/);
  });

  it("rejects non-HTTPS gateway base URLs", () => {
    expect(() =>
      resolveGeminiConfig({
        GEMINI_PROVIDER: "gateway",
        GEMINI_FDE_TALENT_HUNT_KEY: "th_test_dummy_key_12345",
        GEMINI_API_BASE_URL: "http://insecure.example.com",
      }),
    ).toThrow(/https:\/\//);
  });

  it("supports standard mode ONLY when explicitly configured", () => {
    const cfg = resolveGeminiConfig({
      GEMINI_PROVIDER: "standard",
      GEMINI_API_KEY: "AIza_personal_dummy_key_123456",
    });
    expect(cfg.provider).toBe("standard");
    expect(cfg.baseUrl).toBeUndefined();
    expect(cfg.apiKey).toBe("AIza_personal_dummy_key_123456");
  });

  it("exposes booleans and provider mode only in health flags (zero keys/URLs)", () => {
    const flags = getHealthEnvFlags({
      GEMINI_PROVIDER: "gateway",
      GEMINI_FDE_TALENT_HUNT_KEY: "th_super_secret_12345",
      GEMINI_API_BASE_URL: OFFICIAL_GATEWAY_BASE_URL,
      ALUMNX_MCP_URL: "https://api.alumnx.com/mcp/secret_token",
      DATABASE_URL: "postgresql://user:pass@host/db",
      SESSION_SECRET: "x".repeat(32),
    });
    const serialized = JSON.stringify(flags);
    expect(flags.geminiProvider).toBe("gateway");
    expect(flags.geminiConfigured).toBe(true);
    expect(flags.geminiGatewayBaseConfigured).toBe(true);
    expect(serialized).not.toContain("th_super_secret_12345");
    expect(serialized).not.toContain("onrender.com");
    expect(serialized).not.toContain("secret_token");
  });

  it("redacts Bearer tokens and x-goog-api-key headers in logger output", () => {
    const out = redactSensitiveText(
      'Authorization: Bearer dummy_tok_98765 x-goog-api-key: dummy_key_abc123',
    );
    expect(out).not.toContain("dummy_tok_98765");
    expect(out).not.toContain("dummy_key_abc123");
    expect(out).toContain("[REDACTED]");
  });
});
