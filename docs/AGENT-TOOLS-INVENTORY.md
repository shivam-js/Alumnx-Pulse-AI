# AGENT-TOOLS-INVENTORY.md — Alumnx Pulse AI

**Purpose:** Formal inventory of every external MCP tool and internal application service used by **Alumnx Pulse AI**, explicitly distinguishing **MCP server tools**, **Gemini function-calling tools**, and **internal deterministic/LLM application services** — with exact names verified against source code.

> **Important architectural note:** Alumnx Pulse uses **zero Gemini native function-calling tool declarations**. All external tool invocations are executed **deterministically by the Next.js backend orchestrator** through a hard-coded read-only MCP allowlist (`src/lib/mcp/client.ts`). The LLM never receives direct tool-execution authority or the schema for `post_job`.

---

## 1. Alumnx Jobs MCP Server Tools (External — Read-Only Allowlist)

Enforced in [`src/lib/mcp/client.ts`](../src/lib/mcp/client.ts):
```ts
export const ALLOWED_MCP_TOOLS = Object.freeze([
  "search_jobs_by_keyword",
  "search_jobs_by_resume",
] as const);
```

### 1.1 `search_jobs_by_keyword`
| Attribute | Specification |
| --- | --- |
| **Exact tool name** | `search_jobs_by_keyword` |
| **Category** | External MCP Server Tool (`@modelcontextprotocol/sdk`, Streamable HTTP) |
| **Access / Permission** | **Read-only** |
| **Purpose** | Searches live open job postings on the Alumnx Jobs Portal matching a role, skill, or keyword. |
| **Input parameters** | `keyword`: `string` *(required — role/skill query)* · `topN`: `number` *(optional/passed as `6` or `8`)* |
| **Output format** | Formatted Markdown numbered list returned inside MCP `content[].text` (also supports JSON fallback via `normalizeMcpJobs()`); parsed into `NormalizedJob[]` (`id`, `title`, `company`, `location`, `workMode?`, `experience?`, `jobUrl`, `description`, `skills[]`, `sourceTool`). |
| **When to call** | (a) User explicitly asks to search/find/list jobs by keyword (`job_search_keyword` intent); (b) Up to 2 supplementary keyword queries during resume matching using extracted `searchKeywords`. |
| **When NOT to call** | Small talk, KB-only factual questions, out-of-scope prompts, or any mutating/posting request. |
| **Authentication** | Server-side `ALUMNX_MCP_URL` (HTTPS personal link, never exposed to client or logs). |
| **Security restrictions** | Verified against `ALLOWED_MCP_TOOLS` before network connection; `isValidHttpsUrl()` & `filterToVerifiedMcpUrls()` guard all rendered URLs. |
| **Error handling** | Timeout (`MCP_TIMEOUT_MS`, default `10s`); graceful fallback message in `searchJobsByKeywordFormatted()`; partial failures tolerated via `Promise.allSettled()` in resume flow. |
| **Telemetry logged** | Structured `logger.info` / `logger.error` with `{ toolName }` and sanitized error (no URL/token/resume text). |
| **Automated tests** | `tests/mcp-allowlist.test.ts` (`6` tests), `tests/job-scorer.test.ts` (`parseMarkdownMcpJobs`, dedup, scoring). |

### 1.2 `search_jobs_by_resume`
| Attribute | Specification |
| --- | --- |
| **Exact tool name** | `search_jobs_by_resume` |
| **Category** | External MCP Server Tool (`@modelcontextprotocol/sdk`, Streamable HTTP) |
| **Access / Permission** | **Read-only** |
| **Purpose** | Retrieves relevant job postings from the Alumnx Jobs Portal based on candidate resume text. |
| **Input parameters** | `resumeText`: `string` *(required, **camelCase**; redacted text sliced to `4,500` chars)* · `topN`: `number` *(passed as `8`)* |
| **Output format** | Formatted Markdown numbered list inside MCP `content[].text` (parsed by `parseMarkdownMcpJobs()` into `NormalizedJob[]`). |
| **When to call** | Only on `POST /api/resumes/upload` **after** magic-byte validation (`≤ 5 MB`), text extraction, sanitization, and PII redaction — run in parallel with `extractStructuredResumeProfile()`. |
| **When NOT to call** | Text-only KB chat, small talk, keyword-only job search without resume, or failed/rejected resume uploads. |
| **Authentication** | Server-side `ALUMNX_MCP_URL` (HTTPS only, never logged or returned to client). |
| **Security restrictions** | Allowlist-checked before transport creation; PII redacted prior to call; HTTPS URL integrity check post-LLM. |
| **Error handling** | `10s` timeout; caught gracefully inside `Promise.allSettled()` so keyword queries can still return jobs or a safe fallback message is shown. |
| **Telemetry logged** | Structured `logger.info` / `logger.error` with `{ toolName }` and sanitized error (zero resume content logged). |
| **Automated tests** | `tests/mcp-allowlist.test.ts` (`6` tests). |

### 1.3 Blocked / Forbidden External MCP Tool: `post_job` *(NEVER AVAILABLE)*
- **Live discovery:** Present on the Alumnx Jobs MCP server tool list.
- **Status:** **Hard-blocked & stripped.** `filterAllowedTools()` removes it from any discovered schema list, and `assertAllowedMcpTool()` throws `ForbiddenMcpToolError` **before** loading env or opening any network socket.
- **Verified by:** `tests/mcp-allowlist.test.ts` asserting `post_job` throws with **zero** outbound `callTool` invocations.

---

## 2. Internal Application Services (Not External / Not Gemini Function Tools)

| Exact Function Name | Source File | Access | Purpose | Input → Output |
| --- | --- | :---: | --- | --- |
| `searchHybridKb()` | `src/lib/rag/kb-service.ts` | Read-only (DB + Embed) | Hybrid RAG: `embedWithTelemetry()` → parallel `pgvector` HNSW cosine Top-10 + Postgres GIN FTS Top-10 → `fuseHybridResults()` (RRF Top-5) → `shouldAbstain()`. | `(query, options?) → { chunks, abstained, telemetry }` |
| `chunkKnowledgeBaseMarkdown()` | `src/lib/rag/chunker.ts` | Pure (CLI ingest) | Structure-aware heading/boundary splitter (`380` tokens, `55` overlap, `[Section > Subsection]` breadcrumbs, SHA-256 hash). | `(docText, options?) → KbChunkDraft[]` |
| `fuseHybridResults()` | `src/lib/rag/retriever.ts` | Pure | Reciprocal Rank Fusion (`k = 60`) over dense vector + sparse FTS candidate lists. | `(vectorResults, ftsResults, topK?) → FusedChunk[]` |
| `shouldAbstain()` | `src/lib/rag/retriever.ts` | Pure | Abstention gate (`bestVectorScore < 0.58 && !hasStrongKeywordMatch`). | `(fusedChunks, minCosine?) → boolean` |
| `buildUpskillTip()` | `src/lib/rag/kb-service.ts` | Pure | Deterministic KB upskilling bridge mapping missing skills (`MCP`, `RAG`, `Agents`) to verified AI FDE Accelerator weeks. | `(missingSkills[]) → string \| undefined` |
| `validateResumeBuffer()` | `src/lib/resume/validator.ts` | Pure | Validates size (`≤ 5 MB`), extension (`.pdf`, `.docx`, `.doc`), and magic bytes (`%PDF-`, `PK\x03\x04`, OLE2). | `(buffer, filename, maxSizeMb?) → ResumeValidationResult` |
| `extractResumeText()` | `src/lib/resume/parser.ts` | Pure (in-memory) | Extracts text via `unpdf` (PDF) or `mammoth` (DOCX); graceful message for legacy `.doc` / scanned PDFs. | `(buffer, format) → Promise<string>` |
| `sanitizeResumeText()` / `redactResumePii()` / `wrapUntrustedResumeForPrompt()` | `src/lib/resume/sanitizer.ts` | Pure | Control-char strip, delimiter neutralization, email/phone redaction, `<UNTRUSTED_RESUME_DATA>` XML guard. | `string → string` |
| `extractDeterministicSkills()` | `src/lib/jobs/rerank.ts` | Pure | Scans resume text against 70+ canonical technical skills as a zero-loss safety net. | `resumeText → string[]` |
| `normalizeResumeProfilePayload()` | `src/lib/jobs/rerank.ts` | Pure | Accepts `camelCase`/`snake_case`, merges deterministic skills, validates with `ResumeProfileSchema` (Zod). | `(rawObj, fallbackText) → ResumeProfile` |
| `extractStructuredResumeProfile()` | `src/lib/jobs/rerank.ts` | Read-only (LLM) | Calls `generateWithTelemetry(stage: "resume_extraction")` + falls back cleanly to deterministic extractor. | `(sanitizedText, onTelemetry?) → Promise<ResumeProfile>` |
| `normalizeMcpJobs()` / `parseMarkdownMcpJobs()` | `src/lib/mcp/normalizer.ts` | Pure | Normalizes JSON & live Markdown MCP payloads; drops non-HTTPS URLs. | `(rawPayload, sourceTool) → NormalizedJob[]` |
| `deduplicateJobs()` | `src/lib/jobs/scorer.ts` | Pure | Deduplicates by canonical HTTPS URL and normalized `(company, title)`. | `NormalizedJob[] → NormalizedJob[]` |
| `scoreJobDeterministically()` | `src/lib/jobs/scorer.ts` | Pure | Transparent fit score (`40%` skill overlap + `25%` role + `20%` seniority + `15%` location/remote). | `(profile, job) → ScoredJobCandidate` |
| `combineHybridJobScore()` | `src/lib/jobs/scorer.ts` | Pure | Blends `55%` deterministic + `45%` LLM semantic score clamped to `[0, 100]`. | `(detScore, llmScore) → number` |
| `filterToVerifiedMcpUrls()` | `src/lib/mcp/normalizer.ts` | Pure | Post-LLM URL integrity check: allows ONLY exact HTTPS URLs returned verbatim by MCP. | `(items, verifiedUrlSet) → T[]` |
| `matchJobsForResume()` | `src/lib/jobs/rerank.ts` | Read-only (MCP + LLM) | Full multi-stage job-matching orchestrator combining MCP calls, dedup, scoring, LLM re-rank, URL check, upskill tips. | `(profile, text, onTelemetry?, preloaded?) → MatchJobsResult` |
| `searchJobsByKeywordFormatted()` | `src/lib/jobs/rerank.ts` | Read-only (MCP) | Formats `search_jobs_by_keyword` results into verified `JobCardPayload[]`. | `(keyword) → { jobCards, error? }` |
| `generateWithTelemetry()` | `src/lib/ai/client.ts` | Read-only (Gemini) | Single Gemini generation gateway: custom `baseUrl`, verified fallback chain, RPM/concurrency/200KB/4096 caps, error classification, exact `servedModel` telemetry. | `(opts, injectedDeps?) → { text, telemetry }` |
| `embedWithTelemetry()` | `src/lib/ai/client.ts` | Read-only (Gemini) | Single Gemini 768-dim embedding gateway (`gemini-embedding-001`) respecting custom `baseUrl` & RPM caps. | `(text, stage?, onTelemetry?) → { embedding, telemetry }` |
| `calculateUsageCost()` | `src/lib/ai/pricing.ts` | Pure | Effective-dated USD cost math (uncached input, cached input, output + thinking tokens). | `(modelId, tokens, at?) → CostBreakdown` |
| `persistUsageEvents()` | `src/lib/analytics/evaluator.ts` | Write (DB) | Inserts `usage_events` rows & increments `conversations` totals atomically. | `(convoId, msgId, reqId, records) → Promise<void>` |
| `evaluateConversationSentimentAsync()` | `src/lib/analytics/evaluator.ts` | Write (DB + LLM) | Post-response `AI_EVALUATED` sentiment & category classifier; **never** overwrites `HUMAN_PROVIDED`. | `(convoId, msgId, reqId) → Promise<void>` |
| `runChatTurn()` | `src/lib/agent/orchestrator.ts` | Orchestrator | Main chat loop: parallel DB load, `tryFastRoute()`, intent fallback, KB/MCP/follow-up dispatch, persistence, telemetry, async eval. | `(convoId, message, onStatus?, opts?) → TurnResult` |
| `getAnalyticsOverview()` | `src/lib/analytics/queries.ts` | Read-only (DB) | Aggregated dashboard KPIs, category distribution, `HUMAN_PROVIDED` vs `AI_EVALUATED`, agreement %, cost trends. | `(range) → AnalyticsOverview` |
