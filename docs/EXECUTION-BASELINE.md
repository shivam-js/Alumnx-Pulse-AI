# EXECUTION-BASELINE.md — Alumnx Pulse AI

**Recorded:** 30 December 2026, 20:01 IST  
**Commit baseline:** `cad212a` (`main`, synced with `origin/main`)  
**Milestone:** Post-architecture approval; initial ₹50 Gemini API credit issued by Alumnx AI Labs.

---

## 1. Baseline Automated Verification Results

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) | `npm run typecheck` | **PASS** — 0 errors |
| ESLint | `npm run lint` | **PASS** — 0 errors, 0 warnings |
| Unit & Security Tests (`Vitest v3.2.7`) | `npm test` | **PASS** — 5/5 suites, **30/30 tests** (2.88s collect / 59ms exec) |
| Production Build (`Next.js 15.5.31`) | `npm run build` | **PASS** — 19/19 routes & pages compiled cleanly |

### Existing Test Suites
- `tests/pricing.test.ts` (7 tests)
- `tests/retriever-rrf.test.ts` (5 tests)
- `tests/job-scorer.test.ts` (5 tests)
- `tests/mcp-allowlist.test.ts` (6 tests)
- `tests/resume-validator.test.ts` (7 tests)

---

## 2. Gemini SDK & Model Audit (Pre-Phase 1)

### SDK Initialization
- **Single initialization site:** `src/lib/ai/client.ts` → `getGenAIClient()`
- **Current gap:** Reads `env.GEMINI_API_KEY` and calls `new GoogleGenAI({ apiKey })` **without** `httpOptions.baseUrl` (hits the standard Google endpoint instead of `https://fde-talent-hunt-geminikeys.onrender.com`).

### All Generation Call Sites
| File | Line | Stage | Notes |
| --- | --- | --- | --- |
| `src/lib/agent/orchestrator.ts` | 204 | `intent_classification` | **Passes explicit `opts.model`** (`GEMINI_LITE_MODEL ?? "gemini-3.1-flash-lite"`) — bypasses full fallback chain! |
| `src/lib/agent/orchestrator.ts` | 273 | `resume_followup` | Uses default primary model + full fallback chain |
| `src/lib/agent/orchestrator.ts` | 305 | `kb_generation` | Uses default primary model + full fallback chain |
| `src/lib/jobs/rerank.ts` | 172 | `resume_extraction` | Uses default primary model + full fallback chain |
| `src/lib/jobs/rerank.ts` | 294 | `job_reranking` | Uses default primary model + full fallback chain |
| `src/lib/analytics/evaluator.ts` | 88 | `sentiment_eval` | **Passes explicit `opts.model`** (`GEMINI_LITE_MODEL ?? "gemini-3.1-flash-lite"`) — bypasses full fallback chain! |
| `scripts/eval-kb.ts` | 38 | `kb_generation` | CLI evaluation script |

### All Embedding Call Sites
| File | Line | Model | Output Dim |
| --- | --- | --- | :---: |
| `src/lib/rag/kb-service.ts` | 29 | `env.GEMINI_EMBEDDING_MODEL` (`gemini-embedding-001`) | `768` |
| `scripts/ingest-kb.ts` | 64 | `env.GEMINI_EMBEDDING_MODEL` (`gemini-embedding-001`) | `768` |

### Hardcoded Model Names Found
- `src/lib/env.ts`: `gemini-3.1-flash-lite` (primary/lite default), `gemini-embedding-001`
- `src/lib/ai/client.ts`: `"gemini-3.5-flash-lite"`, `"gemini-4-hydrogen"` inside `buildFallbackChain()`
- `src/lib/agent/orchestrator.ts`: `"gemini-3.1-flash-lite"` fallback literal on line 206
- `src/lib/analytics/evaluator.ts`: `"gemini-3.1-flash-lite"` fallback literal on line 90
- `src/lib/ai/pricing.ts`: effective-dated catalog (`gemini-3.1-flash-lite`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-embedding-001`, `gemini-embedding-2`)

### Existing Fallback & Rate-Limit Gaps Identified
1. `generateWithTelemetry()` shrinks candidate chain when `opts.model` is supplied explicitly.
2. Fallback chain is static, not driven by verified gateway compatibility.
3. No central gateway RPM limiter (30 RPM limit), concurrency cap, 200 KB request-size guard, or 4,096 max-output-token clamp.
4. No `429` cooldown tracker or non-transient model-unsupported circuit breaker.
5. `src/lib/logger.ts` does not yet redact `Bearer` tokens or non-`AIza` gateway keys.
6. `package.json` defines `"eval:jobs": "tsx scripts/eval-jobs.ts"`, but `scripts/eval-jobs.ts` does not exist yet.

---

## 3. Existing External Integrations & Live State

- **Local `.env.local` keys present (names only):** `DATABASE_URL`, `SESSION_SECRET`, `ALUMNX_MCP_URL`, `DEMO_USER_EMAIL`, `DEMO_USER_PASSWORD`, `GEMINI_API_KEY`. (**Missing:** `GEMINI_FDE_TALENT_HUNT_KEY`, `GEMINI_API_BASE_URL`.)
- **Database (Supabase `ap-northeast-1`):** Confirmed healthy on 30 Dec 2026 — `vector 0.8.2`, `pgcrypto 1.3`, `kb_chunks_embedding_hnsw_idx` (HNSW cosine), `kb_chunks_fts_gin_idx` (GIN `tsvector`), `34/34` KB chunks populated, `model_pricing` populated.
- **Alumnx Jobs MCP (`src/lib/mcp/client.ts`):** Read-only allowlist strictly enforced (`search_jobs_by_keyword`, `search_jobs_by_resume`); `post_job` stripped & unit-tested.
- **Production deployment:** Live at `https://alumnx-pulse-ai.vercel.app/` (region `hnd1`). Currently configured with prior personal Gemini key; will switch to official gateway after Phase 2 compatibility verification and Phase 10 testing.
- **Credit budget:** Official usage endpoint `https://fde-talent-hunt-geminikeys.onrender.com/v1/usage` not yet queried (awaiting `GEMINI_FDE_TALENT_HUNT_KEY` in `.env.local`).
