# GEMINI-COMPATIBILITY-REPORT.md — Official Alumnx Gateway Verification

**Tested:** 30 December 2026, ~20:09 IST  
**Provider:** `gateway` (`GEMINI_FDE_TALENT_HUNT_KEY`, redacted)  
**Gateway Base URL:** `https://fde-talent-hunt-geminikeys.onrender.com`  
**Script:** [`scripts/test-gemini-gateway.ts`](../scripts/test-gemini-gateway.ts)  
**Gateway Budget After Matrix + Embedding Tests:** `user-053` · `budget_usd: $0.55` · `spent_usd: $0.002173` · `remaining_usd: $0.547827` (`7` requests recorded before 2-call thinking retest).

---

## 1. Compatibility Matrix (Live Measured Results)

| Model ID | Generation | JSON Output + System Instructions | Embeddings | Latency (ms) | Status | Notes / Configuration |
| --- | :---: | :---: | :---: | :---: | :---: | --- |
| **`gemini-3.5-flash-lite`** *(Primary — official recommended)* | **PASS** (`ALUMNX_GATEWAY_CONNECTED`) | **PASS** (`{"sum":4,"keyword":"OK"}`, `35 in / 9 out / 0 thk`) | N/A | `1,186` (text) / `1,343` (JSON) | **ENABLED (Primary)** | Fastest, zero thinking overhead on minimal budget |
| **`gemini-3.1-flash-lite`** *(Fallback 1)* | **PASS** | **PASS** (`{"sum": 4, "keyword": "OK"}`, `35 in / 12 out / 0 thk`) | N/A | `2,242` | **ENABLED (Fallback 1)** | Lowest published paid rate (`$0.25/$1.50` per 1M) |
| **`gemini-3.6-flash`** *(Fallback 2)* | **PASS** | **PASS** with `thinkingLevel: "minimal"` (`35 in / 9 out / 0 thk`) | N/A | `1,582` (`1,626` default) | **ENABLED (Fallback 2)** | **Important finding:** Without `thinkingLevel: "minimal"`, spent `116/120` max tokens on thinking and returned empty text. |
| **`gemini-4-hydrogen`** *(Fallback 3)* | **PASS** | **PASS** with `thinkingLevel: "low"`, `maxOutputTokens: 768` (`138 in / 10 out / 44 thk`) | N/A | `2,554` (`2,230` default) | **ENABLED (Fallback 3)** | **Important finding:** Requires `low` (not `minimal`) and larger output budget because thinking counts inside `maxOutputTokens` (`120` cap returned empty). |
| **`gemini-embedding-001`** *(RAG Embeddings)* | N/A | N/A | **PASS** (`768`-dim, `allFinite: true`, cosine `0.546`) | `785` / `674` | **ENABLED (Embeddings)** | Exact match to existing Supabase `kb_chunks` `vector(768)` schema — **zero re-embedding needed**. |

---

## 2. Verified Model Routing & Fallback Chain

Locked into `GEMINI_PRIMARY_MODEL` + `GEMINI_FALLBACK_MODELS`:

```text
Primary:     gemini-3.5-flash-lite   (official starting model, fastest, 0 thinking overhead)
Fallback 1:  gemini-3.1-flash-lite   (lowest cost, 0 thinking overhead)
Fallback 2:  gemini-3.6-flash        (fast with thinkingLevel: minimal)
Fallback 3:  gemini-4-hydrogen       (higher-capability fallback; client maps minimal -> low)
Embeddings:  gemini-embedding-001    (768-dim, matches existing pgvector HNSW index)
```

---

## 3. Raw Sanitized Test Highlights

- **Connectivity (`gemini-3.5-flash-lite`):**
  `{"model":"gemini-3.5-flash-lite","status":"PASS","latencyMs":1186,"output":"ALUMNX_GATEWAY_CONNECTED","usage":{"input":13,"output":8,"thinking":null}}`
- **Thinking-model retest:**
  - `{"model":"gemini-3.6-flash","thinkingLevel":"minimal","maxOutputTokens":512,"status":"PASS","jsonAndSysInst":true,"latencyMs":1582,"raw":"{\"sum\":4,\"keyword\":\"OK\"}","usage":{"input":35,"output":9,"thinking":null}}`
  - `{"model":"gemini-4-hydrogen","thinkingLevel":"low","maxOutputTokens":768,"status":"PASS","jsonAndSysInst":true,"latencyMs":2554,"raw":"{\"sum\":4,\"keyword\":\"OK\"}","usage":{"input":138,"output":10,"thinking":44}}`
- **Embeddings (`gemini-embedding-001`):**
  - Vector 1: `dim=768`, `allFinite=true`, `785 ms`
  - Vector 2: `dim=768`, `allFinite=true`, `674 ms`
  - Cosine similarity: `0.546`
- **Official usage endpoint (`/v1/usage`, `HTTP 200`, `446 ms`):**
  - `{"user":"user-053","budget_usd":0.55,"spent_usd":0.002173,"remaining_usd":0.547827,"requests":7}`

---

## 4. Operational Notes & Gateway Limits Enforced in Code

- **RPM limit:** `30` requests/min → enforced by local sliding-window limiter + `3` concurrent cap + `2s` cooldown on HTTP `429`.
- **Max output limit:** `4,096` tokens (incl. thinking) → clamped inside `generateWithTelemetry()`.
- **Max request size:** `200 KB` → rejected cleanly with `GeminiPayloadLimitError` before calling gateway.
- **No silent endpoint switching:** `resolveGeminiConfig()` refuses to fall back from `gateway` to personal `GEMINI_API_KEY`.
