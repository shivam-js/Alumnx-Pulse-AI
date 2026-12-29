# ADR-001: Core Architecture & Technical Decisions

**Status:** Accepted  
**Date:** 29 December 2026  
**Context:** Solo 5-day build for the Alumnx AI Labs AI FDE Talent Hunt, evaluated heavily on live reliability (30 pts), answer/job-match quality (25 pts), sensible technical decisions (20 pts), and cost/security (10 pts).

---

## Decision 1: Single Full-Stack Next.js (TypeScript) vs Next.js + FastAPI (Python)

- **Chosen:** Single full-stack **Next.js (App Router, TypeScript strict)** deployed on Vercel + Supabase PostgreSQL (`pgvector`).
- **Why:**
  - Eliminates two-service deployment drift, CORS configuration bugs, and free-tier backend cold-start timeouts during evaluator testing.
  - End-to-end type safety via shared Zod schemas across API routes, DB queries, MCP responses, and React UI.
  - Native SSE streaming + official `@google/genai` and `@modelcontextprotocol/sdk` TypeScript SDKs.
  - Pure-JS serverless document parsing (`unpdf`, `mammoth`) avoids native binary failures.
- **Trade-off acknowledged:** Python has slightly richer ML eval libraries. Mitigated with concise `tsx` eval scripts (`eval-kb.ts`, `eval-jobs.ts`) + Vitest. If resume volume exceeds 50k+ uploads/day or requires OCR, extract parsing into a Python Cloud Run worker queue.

---

## Decision 2: Dual-Model Routing (`gemini-3.8-flash` + `gemini-3.5-flash-lite`)

- **Chosen:** Task-tiered Gemini model routing via `@google/genai` (NOT legacy `@google/generative-ai`, NOT deprecated `gemini-2.5-flash`).
  - `gemini-3.5-flash-lite` (`minimal` thinking) → intent routing, query rewriting, categorization, async sentiment eval, rolling summary.
  - `gemini-3.8-flash` (`low`/`medium` thinking) → grounded KB answer generation, structured resume extraction, job re-ranking.
  - `gemini-embedding-001` → text embeddings for KB hybrid RAG.
- **Why:** Cuts per-conversation cost by ~45–60% and reduces latency for classification/sentiment while preserving strong instruction-following and strict abstention on user-facing answers.
- **Bonus FDE rigor:** Effective-dated `model_pricing` table handles `gemini-3.8-flash`'s Jan 1, 2027 rate cutover (`$0.75/$3.75` → `$1.50/$7.50` per 1M) automatically with per-event rate snapshots.

---

## Decision 3: Hybrid KB RAG (`pgvector` + Postgres FTS + RRF) in One Database

- **Chosen:** Single Supabase PostgreSQL instance storing relational data + `pgvector` embeddings + native `tsvector` full-text search, fused with Reciprocal Rank Fusion (`RRF`).
- **Why:**
  - Pure vector search misses exact cohort dates, acronyms (`FDE`), and founder names; pure keyword search misses paraphrased questions. Hybrid + RRF gets the best of both.
  - Avoids operating a separate vector DB (Pinecone/Qdrant/Chroma) — fewer moving parts, ACID deletes, zero sync drift.

---

## Decision 4: Multi-Stage Hybrid Job Re-Ranking vs Raw MCP Output

- **Chosen:** Call `search_jobs_by_resume` **plus** 2–3 targeted `search_jobs_by_keyword` queries derived from extracted resume skills/roles → deduplicate → filter → hybrid score (55% deterministic + 45% LLM semantic re-rank) → strict URL integrity check → optional KB upskilling bridge.
- **Why:** Directly addresses the evaluation requirement that showing raw `search_jobs_by_resume` output unchanged earns only basic marks, while preventing fabricated URLs and explaining *why* each job fits.

---

## Decision 5: Separate Records for `HUMAN_PROVIDED` vs `AI_EVALUATED` Feedback

- **Chosen:** Store explicit human ratings and AI-inferred sentiment as distinct typed `feedback_events` records (never overwriting a human rating with AI inference).
- **Why:** Guarantees transparent auditability on the dashboard, lets evaluators filter Human-only vs AI-only, and unlocks a **Human vs AI Agreement %** metric showing trust in the automated sentiment evaluator.

---

## Decision 6: Hard Read-Only MCP Tool Allowlist

- **Chosen:** Code-level `Set` allowlist (`search_jobs_by_keyword`, `search_jobs_by_resume`) enforced before both schema exposure and execution, plus an automated unit test asserting `post_job` throws.
- **Why:** Zero risk of accidentally mutating the live Alumnx Jobs portal through prompt injection or LLM tool hallucination.
