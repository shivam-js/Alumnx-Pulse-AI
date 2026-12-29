# Alumnx Pulse

> **Grounded AI Career Concierge & Observability Platform for Alumnx AI Labs**  
> Built by **Shivam Prasad** for the **Alumnx AI Labs — AI FDE Talent Hunt (Dec 2026 – Jan 2027)**.

[![Live Demo](https://img.shields.io/badge/Live_App-alumnx--pulse--ai.vercel.app-008069?logo=vercel)](https://alumnx-pulse-ai.vercel.app)
[![CI](https://img.shields.io/badge/Tests-29%2F29_Passing-22C55E?logo=vitest)](#verification--testing)
[![Next.js](https://img.shields.io/badge/Next.js-15.5_App_Router-black?logo=next.js)](#tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript)](#tech-stack)
[![Gemini](https://img.shields.io/badge/Google_GenAI-Gemini_3.5_Flash--Lite_%2B_4_Hydrogen-4285F4?logo=google)](#tech-stack)
[![MCP](https://img.shields.io/badge/MCP-Read--Only_Allowlist-4F46E5)](#security--safety)
[![Postgres](https://img.shields.io/badge/Supabase-pgvector_%2B_GIN_FTS-336791?logo=postgresql)](#system-overview)

---

## Live Links & Deliverables

| Deliverable | Link / Details |
| --- | --- |
| **Live Deployed App** | https://alumnx-pulse-ai.vercel.app |
| **System Health Check** *(boolean flags only)* | https://alumnx-pulse-ai.vercel.app/api/health |
| **GitHub Repository** | https://github.com/shivam-js/Alumnx-Pulse-AI |
| **Architecture & Flowcharts** | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| **Test Reviewer Login** | Provided in the official submission form *(never committed to public repo)* |
| **Explanation Video (2–3 min)** | `<TBD — record using DEMO-VIDEO-SCRIPT.md>` |

---

## Customer Problem (Forward Deployed Engineering Framing)

Prospective learners visiting **Alumnx AI Labs** need fast, accurate, zero-hallucination answers about programs, cohorts, fees, founders, and alumni outcomes — plus tailored job matches from their resume. Meanwhile, the Alumnx team needs operational visibility into what learners ask, how satisfied they are (even when they don't click a rating button), and exactly what every AI workflow costs.

**Alumnx Pulse** solves all three problems in one fast, production-deployed full-stack web app:

1. **Scope 1 — Grounded WhatsApp-Style Chat & Cost Observability (`/chat`)**
   - Multi-turn conversational assistant grounded **exclusively** in the official Alumnx AI Labs Knowledge Base (`pgvector` HNSW cosine similarity + Postgres GIN full-text search + Reciprocal Rank Fusion).
   - Strict abstention when information is absent from the KB (zero hallucination, citations hidden on abstention).
   - Persistent cross-session chat history with searchable sidebar, auto-titling, inline rename, delete, copy-reply button, and 0ms instant thread switching (SWR client cache + `AbortController`).
   - Query-level **and** conversation-level token & USD cost breakdowns covering input, cached, output, and thinking tokens across every pipeline stage, powered by an **effective-dated pricing registry** (handles `gemini-3.8-flash` Dec 31, 2026 vs Jan 1, 2027 rate cutover automatically).

2. **Scope 2 — Resume Analysis & Smart Job Matching (`/chat`)**
   - In-chat PDF and Word (`.docx` / graceful `.doc` guidance) resume upload with optimistic upload bubble, spinner, and drag-and-drop overlay.
   - Magic-byte validation (5 MB cap), PII redaction, and `<UNTRUSTED_RESUME_DATA>` prompt-injection delimiters.
   - Structured LLM extraction merged with a **70+ tech-skill deterministic safety net** (handles `snake_case`/`camelCase` drift so skills never drop to `0`).
   - Parallel **direct backend MCP integration** (`search_jobs_by_resume` using exact live camelCase `resumeText` + targeted `search_jobs_by_keyword`), native Markdown list parser, deduplication, deterministic + LLM hybrid re-ranking, HTTPS URL integrity check, and verified KB upskilling tips.
   - **Hard read-only MCP allowlist:** `post_job` is stripped from discovered schemas and blocked at code level with automated unit tests.
   - Interactive Job Card filters (`All`, `Remote / Hybrid`, `70%+ Match`), contextual follow-up chips, resume follow-up Q&A enriched with real KB program context, and one-click **Delete Resume Data**.

3. **Scope 3 — Analytics Dashboard & Dual-Source Sentiment (`/dashboard`)**
   - Executive Insights strip displaying **Avg Cost / Query**, **Projected Cost / 1,000 Queries**, **Top Learner Intent**, and **Feedback Coverage Split**.
   - KPI cards (`Total Conversations`, `Total Queries`, `Total Tokens`, `Estimated Cost USD`) with date-range filtering (`7d` / `30d` / `90d`).
   - **Question Types** distribution, **Sentiment Distribution** donut (`Happy` / `Neutral` / `Not happy`), and **Feedback Source** split strictly differentiating **`Human Provided`** vs **`AI Evaluated`** + **Human vs AI Agreement %**.
   - Dual-axis **Token Usage & Cost Trend**, **Stage-Wise Cost Breakdown**, filterable **Recent Conversations** table, turn-by-turn **Drill-Down Drawer** (Esc / backdrop close), and PII-free **CSV Export**.

---

## Verified Live Benchmarks & Product Polish

| Metric | Measured Result |
| --- | --- |
| **Knowledge Base Ingestion (`alumnx-kb.md`)** | `34` chunks / `24` unique numbered sections · **`$0.0012`** total embed cost |
| **Golden KB Factual Accuracy** | **`21/21` (`100%`)** on completed queries *(full log: [EVALUATION.md](./EVALUATION.md))* |
| **Out-of-Scope Abstention Rate** | **`5/5` (`100%`)** — zero hallucinations on funding, salary, degrees, flights, or weather |
| **Avg Cost per KB Query** | **`< $0.001`** (`$0.0239` across 24 eval queries) |
| **Live Resume Matching** | **`43` skills extracted** · ranked **`98%` / `94%`** matches with verified `alumnx.com/jobs/...` links |
| **Live MCP Security Verification** | Confirmed live server exposes `post_job` — **stripped & hard-blocked by allowlist** |
| **Automated Test Suite (`Vitest`)** | **`29/29` tests passing** (`5` suites) · `0` TypeScript errors · `0` ESLint errors |
| **Production Build (`Next.js 15.5`)** | **`19/19` routes & pages** compiled cleanly |

### UX & Performance Engineering
- **Co-located Serverless Region:** Vercel deployed in **`hnd1` (Tokyo)** via [`vercel.json`](./vercel.json) right next to Supabase (`ap-northeast-1`) to minimize DB round-trip latency.
- **0ms Instant UI Flows:** Instant **New Chat** (lazy DB creation on first send — zero orphan rows), **0ms SWR chat switching**, direct **SSE reply rendering**, **0ms deterministic fast-path router** (skips LLM routing on clear greetings, KB queries, job keywords & resume follow-ups), and parallel resume extraction + MCP retrieval.
- **Modern Design System:** Zero-flash **Dark / Light mode** toggle across every route (authentic WhatsApp Dark palette + dark-mode-aware Recharts), rotating friendly **`TypingBubble`** with elapsed timer, **mobile-first `100dvh` fixed chat shell** with safe-area footer & slide-over drawer, personalized greeting, offline detection banner, and one-click **Retry**.
- **Production Resilience:** Per-attempt timeouts, exponential backoff, graceful model fallback (`gemini-3.5-flash-lite` → `gemini-4-hydrogen`), and guaranteed Vercel-safe `AI_EVALUATED` sentiment persistence.

---

## System Overview

```mermaid
flowchart LR
    U[User / Evaluator] --> UI[Next.js 15 Web App<br/>Chat · Resume · Analytics · Dark/Light]
    UI --> API[API Route Handlers<br/>JWT Auth · Rate Limit · hnd1 Tokyo]
    API --> ORCH[Agent Orchestrator<br/>Fast-Path Router + Cost Metering]
    ORCH --> KB[Hybrid KB RAG<br/>pgvector HNSW + GIN FTS + RRF]
    ORCH --> RES[Resume Parser<br/>Magic Bytes · unpdf/mammoth · Safety Net]
    ORCH --> MCP[Alumnx Jobs MCP Client<br/>READ-ONLY Allowlist]
    ORCH --> LLM[Google GenAI SDK<br/>3.5 Flash-Lite + 4 Hydrogen Fallback]
    ORCH --> DB[(Supabase PostgreSQL<br/>10 Tables + Effective-Dated Pricing)]
    MCP -->|search_jobs_by_keyword<br/>search_jobs_by_resume| PORTAL[Alumnx Jobs MCP Server]
```

> Complete flowcharts, DB ERD, and API contracts: **[ARCHITECTURE.md](./ARCHITECTURE.md)** (submitted for Milestone 1).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework & Language** | Next.js 15.5 (App Router), React 19, TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`) |
| **UI & Charts** | Tailwind CSS (class-based Dark/Light mode), Lucide Icons, Recharts, `react-markdown` + `remark-gfm` |
| **AI SDK & Models** | Official `@google/genai` SDK — `gemini-3.5-flash-lite` (primary, `1.06s` live), `gemini-4-hydrogen` (fallback), `gemini-embedding-001` (768-dim) |
| **MCP Client** | Official `@modelcontextprotocol/sdk` (Streamable HTTP) with read-only allowlist & native Markdown list parser |
| **Document Parsing** | `unpdf` (PDF), `mammoth` (DOCX), magic-byte validation, PII redaction, XML prompt-injection guard |
| **Database & ORM** | Supabase PostgreSQL (`pgvector` HNSW + GIN `tsvector` FTS) + Drizzle ORM |
| **Auth & Security** | `jose` (`HttpOnly` JWT), `bcryptjs`, Zod env/payload validation, sliding-window rate limits, CSP headers |
| **Testing & CI/CD** | Vitest (`29` tests), ESLint, GitHub Actions CI, Vercel (`hnd1`) |

---

## Quick Start (Local Development)

> **Prerequisites:** Node.js `>= 20 LTS`, `npm >= 10`, PostgreSQL with `pgvector` (Supabase recommended), a Gemini API key, and your personal Alumnx Jobs MCP URL.

```bash
# 1. Clone the repository
git clone https://github.com/shivam-js/Alumnx-Pulse-AI.git
cd Alumnx-Pulse-AI

# 2. Install dependencies
npm install

# 3. Configure environment variables (NEVER commit .env.local!)
cp .env.example .env.local
# Fill in DATABASE_URL, GEMINI_API_KEY, ALUMNX_MCP_URL, SESSION_SECRET (32+ chars),
# DEMO_USER_EMAIL, and DEMO_USER_PASSWORD

# 4. Enable pgvector & push schema (run src/db/init-pgvector.sql in SQL Editor first)
npx drizzle-kit push --force

# 5. Seed effective-dated Gemini pricing catalog + optional reviewer login
node --env-file=.env.local --import tsx scripts/seed.ts

# 6. Ingest the official Alumnx AI Labs Knowledge Base into pgvector + FTS
node --env-file=.env.local --import tsx scripts/ingest-kb.ts --file data/knowledge-base/alumnx-kb.md

# 7. Start the development server
npm run dev
```

Open `http://localhost:3000` (Landing), `http://localhost:3000/chat` (Assistant), and `http://localhost:3000/dashboard` (Analytics).

### Environment Variables

See [`.env.example`](./.env.example) for the complete template. Required keys:
- `DATABASE_URL` — Supabase Transaction Pooler URI (`?sslmode=require`)
- `GEMINI_API_KEY` — Google Gemini API key (server-side only)
- `GEMINI_PRIMARY_MODEL` — Defaults to `gemini-3.5-flash-lite`
- `ALUMNX_MCP_URL` — Personal MCP endpoint from `https://alumnx.com/jobs` (server-side only)
- `SESSION_SECRET` — Cryptographically random 32+ character string

---

## Verification & Testing

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint check
npm test            # 29 unit & security tests (MCP allowlist, pricing cutover, RRF, resume validator)
npm run build       # Production Next.js build (19 routes)

# Live Golden KB Eval (requires .env.local + ingested KB)
node --env-file=.env.local --import tsx scripts/eval-kb.ts
```

---

## Security & Safety

- **Zero Secrets in Repo or UI:** `GEMINI_API_KEY` and `ALUMNX_MCP_URL` live strictly in server-side env vars. `/api/health` returns boolean flags only. CI runs a portable `git grep` secret check on every push.
- **Hard Read-Only MCP Allowlist:** Only `search_jobs_by_keyword` and `search_jobs_by_resume` are permitted. Calling `post_job` (or any unlisted tool) throws `ForbiddenMcpToolError` before any network call (verified by automated tests).
- **Safe Resume Handling:** PDF/DOCX magic-byte verification, 5 MB cap, XML prompt-injection delimiters, PII redaction, in-memory parsing, one-click user deletion, and synthetic/personal resumes only for testing.
- **Full details:** [SECURITY.md](./SECURITY.md).

---

## Documentation Index

| Document | Purpose |
| --- | --- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Submitted flowcharts, pipeline deep dives, ERD & API contracts *(unchanged)* |
| [REQUIREMENTS.md](./REQUIREMENTS.md) | Complete PRD, FR/NFR specifications, and 100-pt rubric traceability |
| [TECH-STACK.md](./TECH-STACK.md) | Stack rationale, model routing, and verified 2026/2027 Gemini pricing |
| [EVALUATION.md](./EVALUATION.md) | Live empirical benchmarks, golden KB eval results, and MCP smoke-test notes |
| [SECURITY.md](./SECURITY.md) | Secrets policy, MCP `post_job` allowlist, resume hardening & leak checklist |
| [ROADMAP.md](./ROADMAP.md) | Day-by-day execution plan from launch to submission |
| [DEMO-VIDEO-SCRIPT.md](./DEMO-VIDEO-SCRIPT.md) | Timestamped 2m 45s explanation video script & safety checklist |
| [docs/ADR-001-tech-stack.md](./docs/ADR-001-tech-stack.md) | Architecture Decision Records explaining key trade-offs |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Engineering standards and verification gates |

---

## License

MIT
