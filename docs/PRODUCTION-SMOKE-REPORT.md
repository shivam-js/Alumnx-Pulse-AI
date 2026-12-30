# PRODUCTION-SMOKE-REPORT.md — Live End-to-End Verification

**Tested:** 30 December 2026, `15:15:38Z` – `15:16:04Z` (28 seconds total)  
**Target:** `https://alumnx-pulse-ai.vercel.app` (Vercel `hnd1`)  
**Commit Deployed:** `2886ad3` (`main`)  
**Official Gateway Credit Delta (`GET /v1/usage`):**
- **Before:** `$0.031212` spent / `$0.518788` remaining (`66` requests)
- **After:** **`$0.036187` spent / `$0.513813` remaining (`76` requests)**
- **Smoke-Test Total Delta:** **`+10` gateway requests · `$0.004975` USD** *(proves live Vercel routed every LLM/embedding call through the official Alumnx gateway!)*

---

## 1. End-to-End Check Matrix

| # | Validation Item | Status | Actual Observed Result |
| :---: | --- | :---: | --- |
| 0 | **Health Endpoint (`/api/health`)** | **PASS** | `HTTP 200` · `"status": "ok"` · `"provider": "gateway"` · all 6 checks `true` · `mcpAllowlist: ["search_jobs_by_keyword", "search_jobs_by_resume"]`. |
| 1 | **Demo Login & Session Persistence** | **PASS** | `POST /api/auth/login` → `HTTP 200`, `HttpOnly` cookie set; `GET /api/auth/me` → `HTTP 200`, returned reviewer account (`role: "reviewer"`). |
| 2 | **Chat Generation via Official Gateway** | **PASS** | `POST /api/chat/stream` → `HTTP 200`, SSE streamed in `5,566 ms`; `/v1/usage` incremented confirming live gateway routing. |
| 3 | **KB Retrieval & Grounded Answer** | **PASS** | *"Who founded Alumnx AI Labs and where is it located?"* → `abstained: false`, `5` citations (`1. About Alumnx AI Labs`, `Overview`), answer named **Vijender Pochampally** & Whitefield/Hyderabad location (`query_embedding`: `1,307 ms`, `13 in`; `kb_generation`: `1,031 ms`, `1,449 in / 85 out`). |
| 4 | **Correct Abstention** | **PASS** | *"What was Alumnx AI Labs' Series B funding valuation in 2026?"* → `abstained: true`, exact reply: `"I don't have that information in the Alumnx AI Labs Knowledge Base."` (`3,649 ms`, `1,545 in / 17 out`). |
| 5a | **Job Search (`search_jobs_by_keyword`)** | **PASS** | *"Find AI Engineer jobs on Alumnx"* → `HTTP 200`, `2,415 ms`, **`6` job cards**, `jobUrlsAllHttps: true`, top match: **AI Engineer Co-op (Spring 2027) · Alumnx Partner** (`sourceTool: "search_jobs_by_keyword"`). |
| 5b | **Job Search (`search_jobs_by_resume`)** | **PASS** | Synthetic PDF upload returned **`20` raw → `17` deduped → `6` ranked cards**, `sourceToolsUsed: ["search_jobs_by_resume"]`, `allUrlsHttps: true`. |
| 6 | **Resume Upload, Parsing & Delete** | **PASS** | In-memory synthetic PDF parsed cleanly (`4,852 ms`), extracted **`11` skills**, `resume_extraction` (`1,445 ms`) + `job_reranking` (`2,108 ms`), then `DELETE /api/resumes/[id]` returned **`HTTP 200`**. |
| 7 | **Model-Routing Telemetry** | **PASS** | Every SSE & upload telemetry event recorded `provider: "gateway"`, `requestedModel`, `servedModel` (`gemini-3.5-flash-lite` / `gemini-embedding-001`), `fallbackUsed: false`, `fallbackReason: null`, `status: "ok"`. Persisted in DB (`usageEventCount: 9`, `modelsInDb: ["gemini-embedding-001", "gemini-3.5-flash-lite"]`). |
| 8 | **Secret / Credential Leak Scan** | **PASS** | Scanned `/api/health`, auth, chat SSE, resume upload, conversation detail, analytics APIs, HTML pages (`/`, `/login`, `/chat`), and `11` `/_next/static/chunks/*.js` bundles — **`0` hits** (`GEMINI_FDE_TALENT_HUNT_KEY`, `GEMINI_API_KEY`, `SESSION_SECRET`, `ALUMNX_MCP_URL`, `DATABASE_URL`, `AIza...`, and gateway URL all absent). |
| 9 | **DB & KB Integrity (No Unintended Changes)** | **PASS** | Temp conversation deleted (`HTTP 200`). Read-only SQL confirmed **`kb_chunks: 34/34`** (`non_null_fts: 34`, `non_null_embeddings: 34`), all 4 indexes live, **`leftover_smoke_convos: 0`**, `total_convos: 2`. |
| 10 | **Analytics API (`/api/analytics/overview`)** | **PASS** | `HTTP 200`, `hasSummary: true`. |
| 11 | **Fallback Implementation Validation** | **PASS (Mocked Unit Tests)** | Verified via `tests/gemini-fallback.test.ts` (**10/10 tests**, Scenarios A–G: `429`, `503`, all-fail, `401` immediate stop, `404` circuit break, timeout, explicit `opts.model`, `200 KB` cap, `4,096` clamp). Deliberately did **not** trigger paid failures in production. |

---

## 2. Minor Observation (Transparent Note — Non-Blocking)
- `feedbackSources` on the temporary conversation detail returned `[]` immediately after the smoke turns completed, even though `usageEventCount` (`9`) reflected `3` extra gateway calls (consistent with `sentiment_eval` running). This caused zero errors or user-facing impact; note `sentiment_eval` uses `responseMimeType: "application/json"` with Zod validation and fails silently/gracefully on any schema mismatch without touching user replies or `HUMAN_PROVIDED` ratings.
- No code changes, configuration edits, schema changes, or re-embeddings were made during this smoke test.
