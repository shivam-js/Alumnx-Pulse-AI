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
| **AI SDK** | `@google/genai` *(official current SDK)* | Latest stable | Unified access to `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-embedding-001`, structured JSON output, and full `usageMetadata` | `@google/generative-ai` (**legacy — DO NOT USE**) |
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

## 2. Gemini Model Routing Strategy (Cost & Quality Optimized)

Instead of sending every task to one expensive model, **Alumnx Pulse** routes each pipeline stage to the optimal model:

| Pipeline Stage | Model ID | Thinking Level | Why |
| --- | --- | --- | --- |
| **Intent Classification & Query Rewriting** | `gemini-3.5-flash-lite` | `minimal` | Ultra-fast, lowest cost ($0.30 / $2.50 per 1M); deterministic JSON routing (`kb_qa`, `job_search`, `resume_followup`, `smalltalk`, `out_of_scope`) |
| **KB Query & Chunk Embeddings** | `gemini-embedding-001` | N/A | Dedicated text-only embedding model ($0.15 / 1M input tokens), great retrieval quality, low latency |
| **Grounded KB Answer Generation** | `gemini-3.8-flash` | `low` or `medium` | Strong instruction following, strict abstention compliance, natural WhatsApp-ready conciseness |
| **Structured Resume Extraction** | `gemini-3.8-flash` | `low` | High accuracy extracting nested skills, YoE, roles, and preferences into strict JSON schema |
| **Job Re-Ranking & Fit Explanation** | `gemini-3.8-flash` | `low` | Nuanced skill-equivalence reasoning (`FastAPI ≈ Python backend`, `LLM apps ≈ GenAI`) + grounded "why it fits" bullets |
| **Question Categorization** | `gemini-3.5-flash-lite` | `minimal` | Simple fixed taxonomy classification — wasteful on larger models |
| **AI Sentiment Evaluation (Async)** | `gemini-3.5-flash-lite` | `minimal` | Runs post-response when human feedback is absent; classifies `Happy` / `Neutral` / `Not happy` + confidence + rationale |
| **Rolling Conversation Summary** | `gemini-3.5-flash-lite` | `minimal` | Compresses older turns (> 12 messages) to keep context tokens lean and accurate |

> **Fallback Option:** If quota/availability requires switching the primary reasoning model, configure `GEMINI_PRIMARY_MODEL=gemini-4-hydrogen` or `gemini-3.6-flash` via environment variable — zero code change required. Avoid `gemini-2.5-flash` (deprecated in Google AI Studio).

---

## 3. Verified Gemini API Pricing Table (USD per 1M Tokens)

> **CRITICAL HACKATHON DATE DETAIL:** This talent hunt runs **29 Dec 2026 → 3 Jan 2027**. Per official Gemini Developer API pricing, **`gemini-3.8-flash` switches from introductory pricing to standard pricing on January 1, 2027!**  
> Our `model_pricing` DB table is **effective-dated** so every query stores the exact rate in effect at the moment it executed.

| Model ID | Effective From | Input ($ / 1M) | Cached Input ($ / 1M) | Output incl. Thinking ($ / 1M) | Notes |
| --- | --- | :---: | :---: | :---: | --- |
| `gemini-3.8-flash` | `2026-01-01` (thru `2026-12-31`) | `$0.75` | `$0.075` | `$3.75` | Introductory pricing |
| `gemini-3.8-flash` | `2027-01-01` | `$1.50` | `$0.15` | `$7.50` | Standard pricing |
| `gemini-4-hydrogen` | `2026-01-01` | `$1.50` | *(per catalog)* | `$7.50` | Fast alternative / fallback |
| `gemini-3.5-flash-lite` | `2026-01-01` | `$0.30` | *(per catalog)* | `$2.50` | Fastest, low-cost routing/eval |
| `gemini-embedding-001` | `2026-01-01` | `$0.15` | N/A | N/A | Text-only embeddings |
| `gemini-embedding-2` | `2026-01-01` | `$0.20` | N/A | N/A | Multimodal optional upgrade |

### Cost Calculation Formula (Implemented in `src/lib/ai/pricing.ts`)

```text
billable_uncached_input = max(0, prompt_tokens - cached_tokens)
cost_usd =
  (billable_uncached_input / 1_000_000) * rate.input_per_m
+ (cached_tokens           / 1_000_000) * rate.cached_input_per_m
+ ((output_tokens + thinking_tokens) / 1_000_000) * rate.output_per_m
```

*(Note: verify whether `candidatesTokenCount` excludes `thoughtsTokenCount` in the active API response so thinking tokens are never double-counted or omitted — handle explicitly and unit-test both cases!)*

### Estimated Unit Economics (Indicative)

- **Typical KB Q&A Turn** (router + 1 embed + ~1,500 input / ~300 output + async category/sentiment): **~$0.0025** (Dec 2026) / **~$0.0045** (Jan 2027) — less than **half a cent** per turn!
- **Typical Resume Upload + Multi-Query MCP Re-Rank**: **~$0.009 – $0.018** depending on resume length & candidate job count.
- **Note on Free Tier vs Paid Credits:** Free tier usage is $0 billed, while our dashboard always displays **Estimated Production Cost (Paid Tier equivalent)** clearly labeled so Alumnx sees realistic unit economics at scale.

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
