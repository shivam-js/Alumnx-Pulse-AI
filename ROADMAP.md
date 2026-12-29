# ROADMAP.md — Execution Plan (29 Dec 2026 → 3 Jan 2027)

**Current Date:** Tuesday, 29 December 2026 (Launch Day)  
**Architecture Form Deadline:** Saturday, 2 January 2027 (`https://forms.gle/6LDgVJLk9NKWiH869`) — *submit early on Day 1/2 to receive Gemini API credits quickly!*  
**Final Deliverables Deadline:** Sunday, 3 January 2027, 23:59:59 IST (`https://forms.gle/qhPwLFgRcu87NuwNA`)  
**Daily Live Support:** 8:30 – 9:00 PM IST with Vijender (WhatsApp group link)

> **Golden FDE Rule from PDF:** *"A smaller product that works well beats a bigger one that breaks."*  
> Lock a **working, deployed end-to-end slice** by end of Day 3 (1 Jan), leaving Day 4–5 for evals, polish, video, and stress testing!

---

## Phase Overview

| Day | Date | Milestone / Focus | Exit Criteria |
| --- | --- | --- | --- |
| **Day 1** | **Tue 29 Dec** | Discovery, Inputs, Repo Scaffold & **Architecture Form Submission** | Official KB exported, MCP URL tested, repo live, Architecture Form submitted for Gemini credits |
| **Day 2** | **Wed 30 Dec** | Database, Auth, KB Ingestion & **Scope 1 (RAG Chat + Cost Meter)** | Grounded multi-turn WhatsApp chat works end-to-end w/ citations, abstention & stage-wise cost tracking |
| **Day 3** | **Thu 31 Dec** | **Scope 2 (Resume Parsing + Read-Only MCP + Hybrid Re-Ranker)** | PDF/DOCX upload → structured profile → parallel MCP calls → ranked job cards w/ verified links + follow-ups |
| **Day 4** | **Fri 1 Jan** | **Scope 3 (Feedback + AI Sentiment + Analytics Dashboard)** + Deploy v1 | Full dashboard live on **Vercel URL** separating `Human Provided` vs `AI Evaluated`; verify Jan 1 pricing cutover! |
| **Day 5** | **Sat 2 Jan** | Evals, Security Audit, UI Polish & Bug Bash | Golden KB eval >= 95%, abstention 100%, `post_job` block test passing, mobile responsive, zero dead buttons |
| **Day 6** | **Sun 3 Jan** | Demo Video, README Finalization & **Early Final Submission** | Record crisp 2:45 video, scrub for leaks, run clean-clone test, submit **before 6:00 PM IST** (6-hr safety buffer!) |

---

## Day-by-Day Action Checklist

### Day 1 — Tue, 29 Dec 2026: Foundation & Early Credits Submission
- [ ] Join the WhatsApp group & read the exact problem statement in group description.
- [ ] Read **About Alumnx AI Labs** Google Doc (`1XV5_rqBboCG7tc4SBrIL7GI1VSVTtpEV2TO4MlVrtyk`).
- [ ] Export the **Knowledge Base** Google Doc (`12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84`) as clean Markdown → save locally in `data/knowledge-base/alumnx-kb.md`.
- [ ] Sign in to `https://alumnx.com/jobs` → click **Connect through MCP** → copy personal URL → save in `.env.local` as `ALUMNX_MCP_URL` (NEVER commit!).
- [ ] *(Optional 5 min)* Test MCP link in Claude Desktop/Web just to inspect the exact response schema of `search_jobs_by_keyword` and `search_jobs_by_resume`.
- [ ] Create GitHub repository `Alumnx-Pulse-AI` (`https://github.com/shivam-js/Alumnx-Pulse-AI.git`) with hardened `.gitignore`, `.env.example`, and all planning docs.
- [ ] **HIGH LEVERAGE:** Submit the **Agent Architecture Form** today (using `docs/ARCHITECTURE-FORM-SUBMISSION.md` + Mermaid diagram image) to receive Gemini API credits ASAP!
- [ ] Attend Vijender's live session (8:30–9:00 PM IST) & note any clarifications.

### Day 2 — Wed, 30 Dec 2026: Scope 1 — KB Hybrid RAG + Cost Tracking
- [ ] Bootstrap Next.js (App Router, TypeScript strict, Tailwind, shadcn/ui) + Supabase Postgres (`pgvector` extension enabled).
- [ ] Define Drizzle schema (`src/db/schema.ts`), run `db:migrate`, and seed `model_pricing` (including `gemini-3.8-flash` effective dates `2026-01-01` & `2027-01-01`).
- [ ] Build `src/lib/env.ts` (Zod), `src/lib/ai/pricing.ts`, and `src/lib/ai/client.ts` (auto-logging `usage_events` per stage).
- [ ] Build and run `scripts/ingest-kb.ts` (heading-aware chunking + `gemini-embedding-001` + `tsvector` FTS).
- [ ] Build Hybrid RAG (`pgvector` cosine + FTS + RRF + abstention gate + citations).
- [ ] Build Auth (`register`, `login`, `logout`, `me`, reviewer account seed).
- [ ] Build WhatsApp-style Chat UI: sidebar history list, green header, date dividers, green user / white AI bubbles w/ ticks, SSE streaming, expandable **Tokens & Cost Pill** (query-level + conversation-level drawer).
- [ ] **Checkpoint:** Ask 5 KB questions (incl. follow-up + out-of-scope) → refresh browser → confirm history persists & exact USD costs match.

### Day 3 — Thu, 31 Dec 2026: Scope 2 — Resume Upload + MCP Smart Matching
- [ ] Build `src/lib/mcp/client.ts` using `@modelcontextprotocol/sdk` with **hard allowlist** (`search_jobs_by_keyword`, `search_jobs_by_resume`) blocking `post_job`.
- [ ] Write Vitest security test asserting `post_job` throws immediately.
- [ ] Build `src/lib/resume/parser.ts` (5 MB cap, magic-byte validation, `unpdf`, `mammoth`, graceful `.doc` check, PII redactor, `<UNTRUSTED_RESUME_DATA>` prompt-injection wrapper).
- [ ] Build structured resume extraction (`gemini-3.8-flash` JSON schema).
- [ ] Build multi-query retrieval + dedupe + deterministic weighted score + LLM re-ranker (`src/lib/jobs/rerank.ts`) + URL integrity check + KB gap-skill bridge.
- [ ] Build chat document upload bubble (paperclip + drag-and-drop), rich Job Cards (`Match %`, `Why it fits`, matched/missing chips, **`View Job ↗`**), and `"Delete Resume Data"` button.
- [ ] Support keyword-only job search + follow-up questions grounded in extracted resume profile & cached session jobs.
- [ ] **Checkpoint:** Upload 2 synthetic resumes (AI Engineer, Full-Stack Dev) + run keyword query → verify zero duplicates, sensible ranking, valid links, tracked costs.

### Day 4 — Fri, 1 Jan 2027: Scope 3 — Analytics, Feedback & AI Sentiment + First Deploy
- [ ] *(Date check!)* Verify `pricing.ts` automatically switched `gemini-3.8-flash` to `$1.50 / $7.50` per 1M starting **2027-01-01**!
- [ ] Build explicit 3-state feedback buttons on every AI bubble (`Happy`, `Neutral`, `Not happy` + optional note) → `HUMAN_PROVIDED`.
- [ ] Build async post-response evaluator (`gemini-3.5-flash-lite`) for question categorization + inferred sentiment (`AI_EVALUATED`, confidence + rationale) — logs its own `usage_events`!
- [ ] Build `/api/analytics/*` endpoints with date-range & feedback-source filtering (`All`, `Human Only`, `AI Only`).
- [ ] Build `/dashboard` UI (clean visual hierarchy):
  - KPI Cards (Conversations, Queries, Tokens, Estimated Cost)
  - Question Types Horizontal Bar Chart
  - Sentiment Distribution Donut Chart
  - **Feedback Source Comparison** (`Human Provided` vs `AI Evaluated` + Agreement %)
  - Token Usage & Cost Trend Dual-Axis Chart + Stage-Wise Cost Breakdown Chart
  - Recent Conversations Table + clickable turn-by-turn Drill-Down Drawer
- [ ] Deploy v1 to **Vercel**, set encrypted env vars, run DB migrations & KB ingest against prod Supabase, test live URL end-to-end!

### Day 5 — Sat, 2 Jan 2027: Evals, Hardening & Polish
- [ ] *(Safety check)* Confirm **Architecture Form** is already submitted & received!
- [ ] Create `data/evals/kb-golden.json` (25–30 test cases from official KB) and run `npm run eval:kb`; tune chunk size / RRF / abstention threshold until accuracy `>= 95%` & abstention `= 100%`.
- [ ] Run `npm run eval:jobs` with 3 synthetic personas + 1 prompt-injection resume; capture Raw MCP vs Hybrid Re-Ranker comparison stats.
- [ ] Seed a clean set of realistic **evaluation conversation runs** (or clearly labeled demo data) so the dashboard looks rich and honest.
- [ ] Audit mobile layout, loading skeletons, empty states, error cards (simulate MCP timeout!), accessibility, and remove any dead buttons.
- [ ] Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `SECURITY.md` leak check.

### Day 6 — Sun, 3 Jan 2027: Video, README & Submission
- [ ] Record 2m 45s demo video following [DEMO-VIDEO-SCRIPT.md](./DEMO-VIDEO-SCRIPT.md).
- [ ] Scrub entire video frame-by-frame to ensure **zero leaked API keys or MCP URLs**.
- [ ] Update `README.md` with live deployed URL, test account instructions (safe reviewer creds via form), architecture image, and real eval benchmark table.
- [ ] Test live URL in an **Incognito browser** from start to finish (login → KB chat → abstention → resume upload → job click → feedback → dashboard).
- [ ] Submit Final Deliverables Form (`https://forms.gle/qhPwLFgRcu87NuwNA`) **by 6:00 PM IST** (well before 23:59:59 IST deadline!).

---

## Top 5 Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| --- | :---: | :---: | --- |
| Personal MCP server schema differs slightly from expectations | Medium | High | Inspect tool schema Day 1; normalize flexibly with Zod + fallback mapper |
| Vercel serverless timeout on resume + multi-query MCP | Medium | High | Set `maxDuration = 60`, run MCP calls in parallel (`Promise.allSettled` w/ 10s cap), return top results even if 1 keyword query times out |
| KB answer hallucinations or dummy screenshot text leak | Low–Med | High | Automated `kb-golden.json` eval + abstention threshold gate + zero dummy data seeded |
| Gemini API credit exhaustion during testing | Low | Med | Use `gemini-3.5-flash-lite` for routing/eval/summary; add per-IP rate limiting; run dev tests sparingly |
| Accidental secret / MCP URL leak on GitHub or video | Low | Fatal | Hardened `.gitignore`, CI `gitleaks`, `/api/health` boolean-only output, video scrub checklist |
