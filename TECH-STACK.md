# TECH-STACK.md — Alumnx Pulse

**Design Philosophy:** Choose boring, reliable, type-safe infrastructure for everything *except* the AI/agent core — where we invest in high-leverage differentiators (Hybrid RAG, Multi-Stage MCP Re-Ranking, Date-Aware Cost Telemetry, Dual-Source Sentiment).

> **Why single full-stack Next.js?** Read the full trade-off analysis in [docs/ADR-001-tech-stack.md](./docs/ADR-001-tech-stack.md).

---

## 1. Stack Summary

| Layer | Choice | Version / Spec | Why This Choice | Alternative Rejected |
| --- | --- | --- | --- | --- |
| **Framework** | Next.js (App Router) + React | Next 15/16, React 19 | Single deployment (FE + API Route Handlers + SSE streaming), zero CORS issues, instant Vercel previews | Next.js + separate FastAPI service (2 deployments, CORS & cold-start risk in 5-day solo build) |
| **Language** | TypeScript | 5.x (`strict: true`) | Shared Zod types across API, DB, LLM structured outputs, and UI | Untyped JS (runtime bugs on MCP/LLM payloads) |
| **Styling & UI** | Tailwind CSS + shadcn/ui + Lucide Icons | Latest stable | Fast, crisp WhatsApp Web visual fidelity + executive analytics cards with dark/light polish | Heavy MUI/AntD (bloated, generic look) |
| **Charts** | Recharts | 2.x/3.x | Composable, responsive Donut, Horizontal Bar, Dual-Axis Line/Area, and Stacked Cost charts | Chart.js (less declarative in React) |
| **State & Fetching** | TanStack Query + React Hook Form | Latest stable | Clean cache invalidation for chat history, feedback mutations, and dashboard filters | Redux (unnecessary boilerplate) |
| **AI SDK** | `@google/genai` *(official current SDK)* | Latest stable | Unified access to `gemini-3.1-flash-lite` (primary), `gemini-3.5-flash-lite` / `gemini-4-hydrogen` (fallbacks), `gemini-embedding-001`, structured JSON output, and full `usageMetadata` | `@google/generative-ai` (**legacy — DO NOT USE**) |
| **MCP Client** | `@modelcontextprotocol/sdk` | Latest stable | Official Streamable HTTP / SSE MCP transport to call `ALUMNX_MCP_URL` directly from backend | Hand-rolled raw JSON-RPC fetch (fragile session negotiation) |
| **Validation** | Zod | 3.x/4.x | Runtime validation for env vars, API requests, MCP tool outputs, and LLM JSON schemas | Manual `if` checks |
| **PDF Parsing** | `unpdf` (or `pdf-parse`) | Latest stable | Pure JS/serverless-safe PDF text extraction (zero native binary breakage on Vercel!) | Python-only `pymupdf` (breaks serverless Node), `pdf2pic` (slow, unneeded) |
| **Word Parsing** | `mammoth` | Latest stable | Clean `.docx` text & heading extraction in Node.js serverless | Heavy LibreOffice binaries |
| **Database & Vector** | PostgreSQL + `pgvector` (Supabase) | Postgres 15+ | Single ACID store for chats, messages, usage logs, feedback, AND vector embeddings + native FTS (`tsvector`) | Separate Pinecone/Chroma DB (extra vendor, sync drift, higher failure surface) |
| **ORM** | Drizzle ORM + `drizzle-kit` | Latest stable | Thin, SQL-transparent, fast serverless cold starts, first-class `pgvector` support | Heavy Prisma engine binary (slower edge/serverless boot) |
| **Authentication** | Auth.js (NextAuth v5) or custom signed HTTP-only JWT session (`jose` + `bcryptjs`) | Latest stable | Zero-magic, minimal-config reviewer login + user registration with `HttpOnly; Secure; SameSite=Lax` cookies | Over-engineered OAuth-only (blocks quick reviewer test login) |
| **Rate Limiting** | Upstash Redis *(optional prod)* or in-memory + DB sliding window | — | Protects Gemini credits and MCP quota from spam/abuse | No rate limiting (credit drain risk!) |
| **Testing & Quality** | Vitest + Playwright (smoke) + ESLint + Prettier | Latest stable | Fast unit tests (incl. MCP `post_job` block, pricing math, RRF math) + end-to-end live smoke checks | Manual-only testing |
| **Deployment** | Vercel (Web + API Routes) + Supabase (DB) | Free/Hobby Tier | Zero-ops deploys, preview URLs per PR, encrypted env vars, HTTPS out of the box | Self-managed VPS (time sink in 5-day hunt) |
| **CI/CD** | GitHub Actions | — | Runs `typecheck`, `lint`, `test`, `build`, and `gitleaks` secret scan on every push | Manual checks before submit |

---

## 2. Gemini Model Routing Strategy (Official Gateway — Verified 30 Dec 2026)

All generation & embedding calls route through the single shared `@google/genai` client in `src/lib/ai/client.ts` configured with **`GEMINI_PROVIDER=gateway`** and **`httpOptions.baseUrl: "https://fde-talent-hunt-geminikeys.onrender.com"`** (never silently falling back to the standard Google endpoint).

Active verified chain (see [`docs/GEMINI-COMPATIBILITY-REPORT.md`](./docs/GEMINI-COMPATIBILITY-REPORT.md)):
- **Primary (all generation stages, official starting model):** **`gemini-3.5-flash-lite`** (`1,186 ms` connectivity, `1,343 ms` JSON+sysInst, `$0.30 / $2.50` per 1M)
- **Fallback 1:** **`gemini-3.1-flash-lite`** (`2,242 ms`, `$0.25 / $1.50` per 1M — lowest cost)
- **Fallback 2:** **`gemini-3.6-flash`** (`1,582 ms` with `thinkingLevel: "minimal"`, `$1.50 / $7.50` per 1M)
- **Fallback 3:** **`gemini-4-hydrogen`** (`2,554 ms` with `thinkingLevel: "low"`, `$1.50 / $7.50` per 1M)
- **Embeddings:** **`gemini-embedding-001`** (`768`-dim, `674–785 ms`, `$0.15 / 1M` input)
- **Gateway Safeguards:** `30 RPM` / `3` concurrent limiter, `200 KB` max request size, `4,096` max output tokens (incl. thinking), strict error classification (`auth` stops immediately; `model_unsupported` marks unavailable).

*(Note: Prior to receiving the talent-hunt key, our Dec 30 architecture revision proposed `gemini-3.1-flash-lite` as primary for lowest cost; per organiser instructions, live runtime starts on `gemini-3.5-flash-lite` with `gemini-3.1-flash-lite` armed as Fallback 1 — switchable via `GEMINI_PRIMARY_MODEL` env var with zero code change.)*

| Pipeline Stage | Model ID | Thinking Level | Why |
| --- | --- | --- | --- |
| **Intent Classification & Query Rewriting** *(fallback when 0ms regex misses)* | `gemini-3.1-flash-lite` | `minimal` | Lowest-cost fast routing; deterministic regex handles common greetings, KB keyword queries, job keyword searches, and resume follow-ups at `$0.00` |
| **KB Query & Chunk Embeddings** | `gemini-embedding-001` | N/A | Dedicated text-only embedding model (`$0.15 / 1M` input tokens, 768-dim); `gemini-3.1-flash-lite` is a generation model, not an embedding model |
| **Grounded KB Answer Generation** | `gemini-3.1-flash-lite` | `minimal` | Strong instruction following and strict abstention compliance at the lowest cost |
| **Structured Resume Extraction** | `gemini-3.1-flash-lite` | `minimal` | Paired with `normalizeResumeProfilePayload()` + 70+ tech-skill deterministic safety net |
| **Job Re-Ranking & Fit Explanation** | `gemini-3.1-flash-lite` | `minimal` | Hybrid scoring (55% deterministic + 45% LLM semantic) keeps cost low and explanations grounded |
| **Resume Follow-Up Q&A** | `gemini-3.1-flash-lite` | `minimal` | Grounded in parsed profile + matched jobs + top-3 KB chunks (`searchHybridKb`) |
| **AI Sentiment Evaluation & Category (Async)** | `gemini-3.1-flash-lite` | `minimal` | Post-response classification (`AI_EVALUATED` stored separately from `HUMAN_PROVIDED`) |
| **Automatic Transient Fallback** | `gemini-3.5-flash-lite` → `gemini-4-hydrogen` | `minimal` (`low` for Hydrogen) | Single attempt per model (`11s` timeout, no within-model backoff loop) on HTTP `429/500/502/503/504` or overload messages |

> **Configuration:** Override `GEMINI_PRIMARY_MODEL` / `GEMINI_LITE_MODEL` via environment variables with zero code change. Avoid `gemini-2.5-flash` (deprecated in Google AI Studio).

---

## 3. Verified Gemini API Pricing Table (USD per 1M Tokens)

> **CRITICAL HACKATHON DATE DETAIL:** This talent hunt runs **29 Dec 2026 → 3 Jan 2027**. Our effective-dated `model_pricing` DB table tracks official rates across date boundaries — including **`gemini-3.8-flash`'s January 1, 2027 cutover** from intro to standard pricing — so any historical or overridden call records the exact rate in effect at execution time.  
> Source: [Google Gemini API Pricing](https://ai.google.dev/gemini-api/docs/pricing).

| Model ID | Effective From | Input ($ / 1M) | Cached Input ($ / 1M) | Output incl. Thinking ($ / 1M) | Notes |
| --- | --- | :---: | :---: | :---: | --- |
| **`gemini-3.1-flash-lite`** | `2026-01-01` | **`$0.25`** | **`$0.025`** | **`$1.50`** | **Default primary & lite model (all generation stages)** |
| `gemini-3.5-flash-lite` | `2026-01-01` | `$0.30` | `$0.03` | `$2.50` | First automatic fallback |
| `gemini-4-hydrogen` | `2026-01-01` | `$1.50` | `$0.15` | `$7.50` | Second automatic fallback |
| `gemini-3.8-flash` | `2026-01-01` (thru `2026-12-31`) | `$0.75` | `$0.075` | `$3.75` | Intro pricing (optional env override; historical catalog) |
| `gemini-3.8-flash` | `2027-01-01` | `$1.50` | `$0.15` | `$7.50` | Standard pricing (optional env override; historical catalog) |
| `gemini-embedding-001` | `2026-01-01` | `$0.15` | N/A | N/A | Text-only 768-dim RAG embeddings |
| `gemini-embedding-2` | `2026-01-01` | `$0.20` | N/A | N/A | Multimodal optional upgrade |

### Cost Calculation Formula (Implemented in `src/lib/ai/pricing.ts`)

```text
billable_uncached_input = max(0, prompt_tokens - cached_tokens)
cost_usd =
  (billable_uncached_input / 1_000_000) * rate.input_per_m
+ (cached_tokens           / 1_000_000) * rate.cached_input_per_m
+ ((output_tokens + thinking_tokens) / 1_000_000) * rate.output_per_m
```

*(Google Gemini's `candidatesTokenCount` excludes `thoughtsTokenCount`, so `outputIncludesThinking` defaults to `false`; both cases are unit-tested in `tests/pricing.test.ts`.)*

### Estimated Unit Economics (Sample Projection)

Based on a small measured `usage_events` sample (`n = 1–3` calls per stage on 30 Dec 2026) projected onto official `gemini-3.1-flash-lite` standard rates (`₹85 = $1 USD`):
- **Typical KB Q&A Turn** (fast-path router + 1 embed + `1,594 in / 226 out` KB answer + async sentiment): **`~$0.000923` (`~₹0.08`)** — or **`~$0.00108` (`~₹0.09`)** when the LLM intent classifier also runs.
- **Typical Resume Upload + Multi-Query MCP Re-Rank** (`2,519 in / 1,259 out` total across extract + re-rank + sentiment): **`~$0.002518` (`~₹0.21`)**.
- **Note on Free Tier vs Paid Credits:** Free tier usage is `$0` billed; our dashboard always displays **Estimated Production Cost (Paid Tier equivalent)** so Alumnx sees realistic unit economics at scale.

---

## 4. Handling `.doc` vs `.docx` Uploads

- **`.pdf`:** Parsed in-memory via `unpdf` (text layer check; detects scanned/empty PDFs and asks user for text-based PDF/DOCX).
- **`.docx`:** Parsed in-memory via `mammoth.extractRawText()`.
- **`.doc` (legacy binary Word 97–2003):**
  - Check OLE2 magic bytes (`D0 CF 11 E0 A1 B1 1A E1`).
  - Attempt pure-JS extraction (`word-extractor`) if available & clean in Node serverless; otherwise return a helpful, non-crashing chat reply explaining how to re-save as `.docx` or `.pdf` in 2 seconds. *(Never silently fail or throw a 500!)*

---

## 5. Package Dependencies (Minimal, Production-Grade)

**Runtime:**
- `next`, `react`, `react-dom`
- `@google/genai`, `@modelcontextprotocol/sdk`, `zod`
- `drizzle-orm`, `postgres`
- `unpdf`, `mammoth`, `word-extractor`
- `@tanstack/react-query`, `recharts`, `lucide-react`, `clsx`, `tailwind-merge`
- `jose`, `bcryptjs`, `date-fns`, `react-markdown`, `remark-gfm`

**Dev:**
- `typescript`, `@types/node`, `@types/react`, `@types/bcryptjs`
- `tailwindcss`, `postcss`, `autoprefixer`
- `drizzle-kit`, `tsx`, `vitest`, `@playwright/test`, `eslint`
