# REQUIREMENTS.md — Alumnx Pulse (PRD & SRS)

**Version:** 1.0  
**Date:** 29 December 2026  
**Event:** Alumnx AI Labs — AI FDE Talent Hunt  
**Deadline:** Sunday, 3 January 2027, 23:59:59 IST  
**Architecture Form Deadline:** Saturday, 2 January 2027

---

## 1. Executive Summary & FDE Framing

### Who is the customer?
**Alumnx AI Labs** — an AI, Data, and Product learning & talent ecosystem that connects learners with industry programs, cohorts, and a live AI/ML/Data Science Jobs Portal (`https://alumnx.com/jobs`).

### What problem are we solving?
1. **Learner Discovery Friction:** Prospective and current learners have scattered questions about Alumnx AI Labs (founders, programs, cohorts, outcomes) and struggle to quickly map their resume to relevant openings on the Alumnx Jobs Portal.
2. **Trust & Hallucination Risk:** Generic chatbots fabricate program details, cohort dates, or job links — damaging brand credibility.
3. **Operational Blind Spots:** Alumnx lacks structured visibility into *what* learners ask, *how satisfied* they are (even when users skip rating buttons), and *how much* AI inference costs per query and conversation.

### What is the product?
**Alumnx Pulse** is a web-based, WhatsApp-style AI conversational concierge integrated with:
- A strictly grounded **Knowledge Base RAG engine**,
- A **Resume Analysis + Smart MCP Job-Matching engine** (read-only),
- **Stage-wise Token & Cost Observability**, and
- An **Analytics, Feedback & AI Sentiment Dashboard**.

---

## 2. Primary Source Documents & Constraints

| Resource | Purpose | Mandatory Rule |
| --- | --- | --- |
| Knowledge Base Google Doc (`12lz4L7rbOod86ouZ_ir5pd_uwySbnuw6uUKwNaZcd84`) | Primary source of truth for founders, courses/programs, cohorts, success stories, org info | **Exclusive source for Scope 1 facts.** Never use dummy text from the PDF screenshots. |
| About Alumnx AI Labs Google Doc (`1XV5_rqBboCG7tc4SBrIL7GI1VSVTtpEV2TO4MlVrtyk`) | Organizational context & mission understanding | Align tone, terminology, and FDE framing. |
| Alumnx Jobs Portal MCP (`https://alumnx.com/jobs`) | Live job search via personal MCP URL (`https://api.alumnx.com/mcp/xxxx`) | Only `search_jobs_by_keyword` and `search_jobs_by_resume`. **NEVER call `post_job`.** |
| WhatsApp Community | Official clarifications & daily 8:30–9:00 PM IST live sessions | Check daily for problem-statement updates. |

---

## 3. Target Users & Personas

1. **Learner / Job Seeker (Primary Chat User)**
   - Asks multi-turn questions about Alumnx programs, cohorts, founders, success stories.
   - Uploads a PDF or Word resume inside the chat to get matched jobs and highlight-worthy skills.
   - Returns later to continue previous conversations.
   - Optionally rates responses (`Happy`, `Neutral`, `Not happy`).
2. **Alumnx AI Labs Team / Evaluator (Primary Dashboard User)**
   - Monitors KPIs, question categories, sentiment distribution, feedback source breakdown (`Human Provided` vs `AI Evaluated`), token consumption, USD costs, and individual conversation logs.
   - Audits answer grounding, cost breakdown per query/conversation, and job-match quality.

---

## 4. Functional Requirements (FR)

### 4.1 Scope 1 — Knowledge-Based Conversational Agent & Token/Cost Tracking

| ID | Requirement | Acceptance Criteria | Priority |
| --- | --- | --- | --- |
| **FR-1.1** | WhatsApp-Style Chat UI | Replicates WhatsApp web UX: header (avatar, title, online status), date-separator pills, outgoing green bubbles with timestamp & read ticks, incoming white bubbles, attachment button, composer with Enter-to-send & Shift+Enter newline, typing indicator, responsive mobile/desktop layout. No real WhatsApp API required. | Must |
| **FR-1.2** | Grounded KB Question Answering | Answers questions about Alumnx AI Labs, founders, courses/programs, cohorts, success stories, and org info using **only** the official Knowledge Base document ingested into the retrieval store. Includes subtle source section citations when helpful. | Must |
| **FR-1.3** | Strict Abstention / Zero Hallucination | If the answer is not present in the Knowledge Base (or retrieval confidence is below threshold), the agent explicitly states it does not have that information in the Alumnx Knowledge Base and offers a safe next step (e.g., asking about available topics or contacting Alumnx). **Never guesses or fabricates dates, prices, founders, or URLs.** | Must |
| **FR-1.4** | Multi-Turn Context | Maintains conversational context within a thread (pronoun resolution, follow-ups like *"Tell me more about it"*, *"When is the next cohort?"*). | Must |
| **FR-1.5** | Persistent History & Cross-Session Memory | Conversations and messages persist in PostgreSQL across page refreshes, logouts, and new sessions. Users see a WhatsApp-style conversation list sidebar to switch between past chats, start a new chat, rename, or delete a chat. Long conversations maintain a rolling summary / context window so facts aren't lost. | Must |
| **FR-1.6** | Token & Cost Tracking (Per Query) | Every assistant response records `input_tokens`, `cached_tokens`, `output_tokens`, `thinking_tokens`, `total_tokens`, model ID, pricing rate snapshot, and estimated USD cost — broken down by **pipeline stage** (`intent_classification`, `query_embedding`, `kb_generation`, `resume_extraction`, `job_reranking`, `sentiment_eval`, `summary_memory`). Exposed via an expandable "Cost & Tokens" pill/drawer per message. | Must |
| **FR-1.7** | Token & Cost Tracking (Per Conversation) | Aggregated totals (input, output, thinking, total tokens, estimated USD cost, stage-wise breakdown) displayed in the chat header drawer and in the Analytics Dashboard conversation drill-down. | Must |
| **FR-1.8** | Date-Aware Pricing Registry | Stores effective-dated USD per 1M token rates (e.g., `gemini-3.8-flash` intro rate through `2026-12-31` and standard rate effective `2027-01-01`). Every `usage_events` row snapshots the exact rate used at runtime so historical costs never drift. | Should (Pro) |
| **FR-1.9** | Streaming Responses | Assistant responses stream smoothly via SSE with a clean typing/progress indicator (`Searching Knowledge Base...`, `Analyzing resume...`, `Matching Alumnx Jobs...`), updating final token telemetry upon stream completion. | Should |

### 4.2 Scope 2 — Resume Analysis & Job Recommendations

| ID | Requirement | Acceptance Criteria | Priority |
| --- | --- | --- | --- |
| **FR-2.1** | In-Chat Resume Upload | Users can upload `.pdf`, `.docx` (and clearly explain/convert or guide for legacy `.doc` if unsupported binary format) via the paperclip button or drag-and-drop directly inside the chat. Renders a WhatsApp-style document message bubble (file badge, filename, file size, timestamp, status). | Must |
| **FR-2.2** | Upload Validation & Safety | Enforce max size (5 MB), MIME + magic-byte validation (`%PDF-`, ZIP/OOXML signature for `.docx`, OLE header check notice for `.doc`), reject executables/corrupt/empty/scanned-image-only PDFs with actionable user feedback. | Must |
| **FR-2.3** | Structured Resume Extraction | Extracts normalized JSON profile via Zod/JSON-schema structured output: `candidate_summary`, `skills` (hard/soft/tools), `experience_years`, `experience_level`, `work_history` (roles, companies, durations, impact highlights), `education`, `certifications`, `preferred_locations` / remote preference, `target_roles`, `domains`. Treats resume text as **untrusted data** (prompt-injection hardened). | Must |
| **FR-2.4** | Direct Agent-to-MCP Integration | Backend agent connects directly to the user's configured `ALUMNX_MCP_URL` (NOT via Claude) using the official MCP client SDK. | Must |
| **FR-2.5** | Hard Read-Only MCP Tool Allowlist | Only `search_jobs_by_resume` and `search_jobs_by_keyword` may be invoked. **`post_job` and any mutating/unlisted tool are strictly forbidden and blocked at code level.** | Must |
| **FR-2.6** | Multi-Query Retrieval + Filtering & Re-Ranking | **Must NOT return raw `search_jobs_by_resume` output unchanged.** Executes: (1) `search_jobs_by_resume`, (2) 2–3 targeted `search_jobs_by_keyword` calls from top extracted roles/skills, (3) URL/ID deduplication, (4) hard/soft filtering (location, remote, experience mismatch), (5) weighted hybrid scoring + LLM re-ranking (skill match %, role alignment, experience fit, freshness/domain match). | Must |
| **FR-2.7** | Rich Job Cards w/ Verified Links | Displays top ranked jobs as WhatsApp-style interactive cards inside the chat: Job Title, Company, Location/Mode, Match Score badge (e.g., `89% match`), "Why it fits" bullet, Matched Skills chips, Missing/Growth Skills chips, and exact **`View Job ↗`** link returned by MCP (opens in new tab with `rel="noopener noreferrer"`). **Never fabricates or alters portal URLs.** | Must |
| **FR-2.8** | Upskilling Bridge to KB *(FDE Differentiator)* | For missing/gap skills on top jobs, checks the Alumnx Knowledge Base and optionally suggests relevant *verified* Alumnx programs only if present in the KB. | Should (Pro) |
| **FR-2.9** | Conversational Follow-Ups on Resume & Jobs | Users can ask follow-up questions in the same thread (*"Which key skills should I highlight for these roles?"*, *"Filter only remote roles"*, *"Why did Job #2 rank above Job #3?"*), grounded in their extracted resume profile + cached session job results. | Must |
| **FR-2.10** | Resume Privacy Controls | Provides a one-click **"Delete my resume data"** action that purges the extracted resume text/profile and uploaded buffer reference from the DB. Never logs raw resume contents in stdout/error logs. | Must |
| **FR-2.11** | Text-Only Keyword Job Search | Even without uploading a resume, users can ask *"Find AI Engineer jobs"* or *"Search React roles"*, which invokes `search_jobs_by_keyword`, ranks results against query intent, and renders rich job cards with verified links. | Must |

### 4.3 Scope 3 — Analytics Dashboard, User Feedback & AI Sentiment

| ID | Requirement | Acceptance Criteria | Priority |
| --- | --- | --- | --- |
| **FR-3.1** | Explicit User Feedback Collection | Every assistant response includes compact, accessible 3-state feedback buttons: **`Happy`**, **`Neutral`**, **`Not happy`** (optional short comment on `Not happy`). Persisted as `source = "HUMAN_PROVIDED"` and can be updated by the user. | Must |
| **FR-3.2** | AI-Based Sentiment Evaluation | When a user does **not** submit explicit feedback, an asynchronous background evaluation infers sentiment (`Happy` / `Neutral` / `Not happy`) from the **conversation context** (not just the single message — considers frustration cues, thanks, repetition, abandonment, or positive progression), storing `confidence` (0–1), short `rationale`, and `source = "AI_EVALUATED"`. Also tracks its own token/cost under stage `sentiment_eval`! | Must |
| **FR-3.3** | Strict Differentiation: Human vs AI Feedback | Dashboard MUST clearly distinguish **`Human Provided`** vs **`AI Evaluated`** across: (a) Feedback Source distribution chart, (b) Sentiment filter toggle (`All` / `Human Provided Only` / `AI Evaluated Only`), (c) explicit color-coded badges on every row of the Recent Conversations table, and (d) Sentiment Agreement indicator when both exist for a turn/conversation. | Must |
| **FR-3.4** | KPI Summary Cards | Displays **Total Conversations**, **Total Queries**, **Total Tokens** (in/out/thinking breakdown tooltip), and **Estimated Cost (USD)** — dynamically filtered by date range (e.g., Last 7 Days, Last 30 Days, Custom Range, All Time). | Must |
| **FR-3.5** | Question Type Categorization | Classifies each user query into clear categories (e.g., `Programs & Courses`, `Job Opportunities`, `Admission & Cohorts`, `Resume Review`, `Career Guidance`, `Founders & About`, `Others`) and displays counts + percentages as a clean horizontal bar chart. | Must |
| **FR-3.6** | Sentiment Distribution Visualization | Donut chart showing `Happy`, `Neutral`, `Not happy` counts & percentages — respecting the active date range and feedback source filter. | Must |
| **FR-3.7** | Token Usage & Cost Trend Chart | Dual-axis time-series chart showing daily **Tokens** and **Estimated Cost (USD)** across the selected period, plus a **Stage-Wise Cost Breakdown** chart (`RAG`, `Resume Parse`, `Job Re-Rank`, `Sentiment Eval`, `Embeddings`, `Intent Router`). | Must |
| **FR-3.8** | Conversation-Level Analytics Table | Paginated, searchable, filterable table showing: `#`, User Question (sample), Category, Sentiment (`Happy`/`Neutral`/`Not happy`), **Sentiment Source** badge (`Human Provided` / `AI Evaluated`), Tokens (`In / Out`), Cost (`$`), Timestamp. Clicking any row opens a detail drawer showing full turn-by-turn messages, stage-wise token/cost breakdown, citations, and sentiment rationale. | Must |
| **FR-3.9** | Sample / Live Data Honesty | Clearly separates any optional seed/demo data vs real user interactions (or uses real test runs created during QA + clearly labeled badge if demo mode is toggled). No fake numbers disguised as live telemetry. | Should (Pro) |
| **FR-3.10** | CSV Export | One-click export of filtered conversation analytics (excluding raw resume PII) for customer reporting. | Could |

### 4.4 Authentication & Access Control

| ID | Requirement | Acceptance Criteria | Priority |
| --- | --- | --- | --- |
| **FR-4.1** | Reviewer-Friendly Access | Supports fast session entry: (a) clean Sign Up / Sign In for persistent multi-device history, plus (b) a dedicated **Test Reviewer Login** documented in the submission form (no sensitive credentials in public repo). Optionally allows anonymous guest trial with upgrade to account. | Must |
| **FR-4.2** | Admin / Dashboard Protection | Analytics Dashboard shows workspace-level metrics; protect destructive admin actions (KB re-ingest, global deletion) behind admin role check. Keep read-only demo dashboard accessible to evaluators via the test login. | Must |

---

## 5. Non-Functional Requirements (NFR)

| Category | Target | Design Mechanism |
| --- | --- | --- |
| **Latency** | First token < 2.0s (KB chat); full answer < 4.5s; resume parse + MCP match < 12s | Fast-path regex + `gemini-3.1-flash-lite`, streaming SSE, parallel MCP tool calls, pgvector HNSW + GIN FTS indexes |
| **Reliability** | Zero unhandled crashes on live demo URL; graceful MCP fallback | Timeouts (10s MCP, 11s LLM per attempt), single-attempt-per-model fallback chain (`429/500/502/503/504`), graceful error card if MCP is temporarily unreachable |
| **Grounding Accuracy** | >= 95% factual accuracy on Golden KB Set; 100% abstention on out-of-scope prompts | Hybrid search + RRF + low-similarity abstention gate + strict system prompt + automated eval suite |
| **Job Match Quality** | Ranked relevance clearly outperforms raw `search_jobs_by_resume` output; 100% valid MCP URLs | Multi-query retrieval + weighted scoring + LLM reranking + URL allow-list check against MCP response payload |
| **Security & Privacy** | Zero leaked keys/MCP URLs; `post_job` 100% unreachable; PII-safe logs | Env-only secrets, Zod validation, MCP allowlist, magic-byte file checks, parameterized SQL, prompt-injection delimiters, security headers |
| **Cost Efficiency** | Average KB query < $0.001–$0.002 USD; all generation on `gemini-3.1-flash-lite` | Cost-first `gemini-3.1-flash-lite` routing + `minimal` thinking, `max_output_tokens` caps, top-k cap |
| **Accessibility** | Keyboard navigable, WCAG AA contrast, ARIA labels on icon buttons | Semantic HTML, focus rings, accessible feedback buttons & chart summaries |
| **Observability** | Structured request IDs, stage latency (`ms`), token totals, error category | `usage_events` + structured JSON server logs (redacted) |

---

## 6. Out of Scope (Explicit Boundaries)

- Real WhatsApp Business API / Meta webhook integration (explicitly not required by PDF).
- Posting, editing, or applying to jobs automatically via MCP (`post_job` is **prohibited**).
- Storing other people's real resumes (testing strictly limited to own or synthetic resumes).
- Voice notes transcription / camera photo OCR (WhatsApp decorative icons can be omitted or disabled cleanly with a tooltip so no dead/broken UI buttons appear).
- Multi-tenant enterprise SSO / billing system.

---

## 7. 100-Point Evaluation Rubric Traceability Matrix

| Evaluation Area | Points | How Alumnx Pulse Secures Max Score | Proof / Deliverable |
| --- | :---: | --- | --- |
| **Working Product** | 30 | Single Vercel deployment (no cold-start failures), end-to-end verified Scopes 1–3, responsive WhatsApp UI + rich dashboard, zero dead buttons | Live URL + QA checklist |
| **Answer & Job-Match Quality** | 25 | Hybrid RAG + strict abstention on official KB doc; multi-query MCP retrieval + weighted + LLM re-ranking + skill gap bridge + verified links | `EVALUATION.md` + automated eval output |
| **Technical Decisions** | 20 | Clean strict TypeScript, modular services, Drizzle/Prisma schema, Zod boundaries, documented ADRs explaining every trade-off | `TECH-STACK.md` + `docs/ADR-001-tech-stack.md` + clean code |
| **Architecture, Video & Explanation** | 15 | Customer-first FDE narrative, crisp Mermaid flowcharts, 2:45 demo video showing live flows + architecture + metrics | `ARCHITECTURE.md` + `DEMO-VIDEO-SCRIPT.md` + 2 Jan form |
| **Cost & Security** | 10 | Date-aware Gemini pricing, thinking-token tracking, stage-wise cost breakdowns, env-only secrets, `post_job` hard-block test, safe ephemeral resumes | `SECURITY.md` + unit test + dashboard telemetry |
| **Total** | **100** | **100% requirement coverage, zero rule violations** | All 3 mandatory deliverables |
