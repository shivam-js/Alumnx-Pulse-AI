# Alumnx Pulse

> **Grounded AI Career Concierge & Observability Platform for Alumnx AI Labs**  
> Built for the **Alumnx AI Labs — AI FDE Talent Hunt (Dec 2026 – Jan 2027)**.

[![Stack](https://img.shields.io/badge/Next.js-App_Router-black?logo=next.js)](#tech-stack)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?logo=typescript)](#tech-stack)
[![Gemini](https://img.shields.io/badge/Google_GenAI-Gemini_3.8_Flash_%2B_3.5_Flash--Lite-4285F4?logo=google)](#tech-stack)
[![MCP](https://img.shields.io/badge/Protocol-MCP_Read--Only_Allowlist-00A884)](#security--safety)
[![Database](https://img.shields.io/badge/Postgres-pgvector_%2B_FTS-336791?logo=postgresql)](#architecture)

---

## Customer Problem (FDE Framing)

Prospective learners and alumni visiting **Alumnx AI Labs** need instant, accurate answers about programs, cohorts, founders, and outcomes — plus tailored job recommendations based on their resumes. Meanwhile, the Alumnx team needs visibility into what learners ask, where the bot succeeds or struggles, how users feel, and exactly what each AI workflow costs.

**Alumnx Pulse** solves all three problems in one cohesive, production-grade web application:

1. **WhatsApp-Style Grounded AI Chat (Scope 1)** — Multi-turn conversational assistant strictly grounded in the official Alumnx AI Labs Knowledge Base (zero hallucination, explicit abstention when info is absent), with persistent cross-session history and per-query + per-conversation token/cost telemetry.
2. **Resume Analysis & Smart Job Matching (Scope 2)** — In-chat PDF/DOCX resume upload with structured skill/experience extraction, direct **read-only MCP integration** to the Alumnx Jobs portal (`search_jobs_by_resume` + `search_jobs_by_keyword`), multi-signal filtering & re-ranking, skill-gap mapping back to Alumnx programs, and exact portal job links.
3. **Analytics, Feedback & AI Sentiment Dashboard (Scope 3)** — Real-time dashboard displaying question categories, explicit **`Human Provided`** feedback vs inferred **`AI Evaluated`** sentiment (clearly separated), token consumption & USD cost trends, stage-wise cost breakdown, and conversation drill-downs.

---

## High-Level Architecture

```mermaid
flowchart LR
    U[User / Reviewer] --> UI[Next.js Web App<br/>WhatsApp Chat + Analytics Dashboard]
    UI --> API[API Route Handlers<br/>Auth · Rate Limit · Validation]
    API --> ORCH[Agent Orchestrator<br/>Intent Router + Stage Telemetry]
    ORCH --> KB[Hybrid KB RAG<br/>pgvector + Postgres FTS]
    ORCH --> RES[Resume Parser<br/>PDF / DOCX + Injection Guard]
    ORCH --> MCP[Alumnx Jobs MCP Client<br/>READ-ONLY Allowlist]
    ORCH --> SENT[Sentiment & Category Evaluator<br/>Async Gemini 3.5 Flash-Lite]
    ORCH --> LLM[Google GenAI SDK<br/>3.8 Flash + 3.5 Flash-Lite]
    ORCH --> DB[(Supabase PostgreSQL<br/>+ pgvector + Audit Tables)]
    MCP -->|search_jobs_by_keyword<br/>search_jobs_by_resume| PORTAL[Alumnx Jobs MCP Server]
```

> Full diagrams, pipeline details, and ERD: see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Key Features

| Scope | Capability | Highlights |
| --- | --- | --- |
| **Scope 1** | Knowledge-Based Chat | Hybrid RAG (vector + FTS + RRF), strict grounding + citations, graceful abstention, multi-turn + cross-session memory |
| **Scope 1** | Token & Cost Tracking | Stage-wise tracking (`intent`, `embedding`, `rag_answer`, `resume_parse`, `job_rerank`, `sentiment`), thinking tokens included, date-aware pricing registry (Dec 31, 2026 vs Jan 1, 2027) |
| **Scope 2** | Resume Analysis | PDF & DOCX upload in chat, magic-byte & size validation, structured extraction (skills, YoE, roles, education, preferences), ephemeral handling + delete action |
| **Scope 2** | Smart Job Recommendations | Multi-query MCP retrieval, deduplication, deterministic + LLM re-ranking (not raw MCP output!), fit score, matched skills, upskilling gaps, verified portal URLs |
| **Scope 3** | Feedback & Sentiment | Explicit 3-state feedback (`Happy` / `Neutral` / `Not happy`) on every AI reply + automatic AI sentiment inference when skipped; `Human Provided` vs `AI Evaluated` strictly separated |
| **Scope 3** | Analytics Dashboard | KPI cards, question categories, sentiment donut, feedback source comparison, token & cost time series, stage cost breakdown, drill-down conversations table |

---

## Documentation Index

| Document | Purpose |
| --- | --- |
| [REQUIREMENTS.md](./REQUIREMENTS.md) | Complete PRD, FR/NFR specifications, acceptance criteria, and 100-pt rubric traceability |
| [TECH-STACK.md](./TECH-STACK.md) | Selected stack, Gemini model routing, verified pricing table, rejected alternatives |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Flowchart diagrams, RAG/MCP/Telemetry pipelines, DB schema, and API contracts |
| [ROADMAP.md](./ROADMAP.md) | Day-by-day execution plan from launch (29 Dec) to final submission (3 Jan 2027) |
| [SECURITY.md](./SECURITY.md) | Secrets policy, MCP `post_job` hard-block, resume safety, leak-prevention checklist |
| [EVALUATION.md](./EVALUATION.md) | Golden KB eval suite, job-ranking benchmarks, and anti-hallucination tests |
| [DEMO-VIDEO-SCRIPT.md](./DEMO-VIDEO-SCRIPT.md) | 2:45 explanation video script & recording checklist |
| [docs/ADR-001-tech-stack.md](./docs/ADR-001-tech-stack.md) | Architecture Decision Records explaining key trade-offs |
| [docs/ARCHITECTURE-FORM-SUBMISSION.md](./docs/ARCHITECTURE-FORM-SUBMISSION.md) | Copy-ready plan for the 2 Jan 2027 Architecture Form |
| [docs/FUTURE-FILES-CHECKLIST.md](./docs/FUTURE-FILES-CHECKLIST.md) | Complete source-code directory blueprint for implementation |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Engineering standards, commit style, and verification gates |

---

## Quick Start (Local Development)

> **Prerequisites:** Node.js >= 20 LTS, `npm` >= 10, PostgreSQL with `pgvector` (e.g., Supabase), a Gemini API key, and your personal Alumnx Jobs MCP URL.

```bash
# 1. Clone the repository
git clone https://github.com/shivam-js/Alumnx-Pulse-AI.git
cd Alumnx-Pulse-AI

# 2. Install dependencies
npm install

# 3. Configure environment variables (NEVER commit .env.local)
cp .env.example .env.local
# Fill in GEMINI_API_KEY, ALUMNX_MCP_URL, DATABASE_URL, SESSION_SECRET, etc.

# 4. Run database migrations & seed pricing catalog
npm run db:migrate
npm run db:seed

# 5. Ingest the official Alumnx AI Labs Knowledge Base
npm run kb:ingest -- --file ./data/knowledge-base/alumnx-kb.md

# 6. Start the development server
npm run dev
```

Open `http://localhost:3000` (Chat) and `http://localhost:3000/dashboard` (Analytics).

### Environment Variables

See [`.env.example`](./.env.example) for the complete, commented list. Minimum required variables:

- `GEMINI_API_KEY` — Google Gemini API key (server-side only)
- `ALUMNX_MCP_URL` — Personal MCP endpoint from `https://alumnx.com/jobs` (server-side only)
- `DATABASE_URL` — PostgreSQL connection string with `pgvector` enabled
- `SESSION_SECRET` — Random 32+ byte secret for signed sessions
- `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD` — Test reviewer account credentials

---

## Verification & Testing

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint / formatting
npm test            # Unit & integration tests (incl. MCP post_job block test)
npm run eval:kb     # Golden Knowledge Base grounding & abstention eval
npm run eval:jobs   # Resume-to-job re-ranking benchmark
npm run build       # Production build verification
```

---

## Security & Safety

- **Zero Secrets in Code or Repo:** `GEMINI_API_KEY` and `ALUMNX_MCP_URL` are strictly read from server-side environment variables.
- **Hard Read-Only MCP Allowlist:** Only `search_jobs_by_keyword` and `search_jobs_by_resume` are permitted. Calling `post_job` (or any unlisted tool) is blocked at the MCP client boundary and verified by automated tests.
- **Safe Resume Handling:** PDF/DOCX magic-byte validation, max file size cap (5 MB), prompt-injection framing, PII-redacted logs, ephemeral processing, and one-click user deletion. Testing uses only personal or synthetic resumes.
- **Full details:** [SECURITY.md](./SECURITY.md).

---

## Live Demo & Deliverables

- **Deployed App URL:** https://alumnx-pulse-ai.vercel.app
- **Health Check (boolean flags only):** https://alumnx-pulse-ai.vercel.app/api/health
- **GitHub Repository:** https://github.com/shivam-js/Alumnx-Pulse-AI
- **Test Login:** Reviewer credentials provided in the official submission form *(never committed in public repo)*
- **Explanation Video (2–3 min):** `<TBD — record using DEMO-VIDEO-SCRIPT.md>`
- **License:** MIT

---

## Verified Live Evaluation Summary

| Metric | Measured Result |
| --- | --- |
| **KB Ingestion (`alumnx-kb.md`)** | `34` chunks / `24` unique sections (`pgvector` HNSW + GIN FTS) · **`$0.0012`** total |
| **Golden KB Factual Accuracy** | **`21/21` (`100%`)** on completed queries *(full notes in [EVALUATION.md](./EVALUATION.md))* |
| **Out-of-Scope Abstention Rate** | **`5/5` (`100%`)** — zero hallucinations on ungrounded prompts |
| **Avg Cost per KB Query** | **`< $0.001`** (`$0.0239` across 24 eval queries) |
| **Live MCP Security Check** | `post_job` confirmed exposed by server & **stripped/blocked by allowlist** |
| **Unit & Security Test Suite** | **`28/28` tests passing** (`Vitest`) · `0` TypeScript/ESLint errors |
