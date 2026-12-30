# Architecture Form Submission Draft (Initial Dec 29 Snapshot)

> **Status:** Archived snapshot of the initial Form 1 draft (`https://forms.gle/6LDgVJLk9NKWiH869`).  
> **Superseded by [`../ARCHITECTURE.md`](../ARCHITECTURE.md)** (updated 30 Dec 2026): all generation stages now use **`gemini-3.1-flash-lite`** (`$0.25/$1.50` per 1M) with `gemini-embedding-001` for embeddings, exact system prompts, structure-aware chunking, PostgreSQL + `pgvector`/HNSW + GIN FTS rationale, and measured-sample cost projections.

---

## Copy-Ready Text Responses

### Project Name
**Alumnx Pulse** — Grounded AI Career Concierge & Observability Platform for Alumnx AI Labs

### 1-Paragraph Summary (Customer Problem & Solution)
As a Forward Deployed Engineer building for **Alumnx AI Labs**, I'm solving two connected problems: learners need accurate, zero-hallucination answers about Alumnx programs/cohorts plus personalized job matching from their resumes, while the Alumnx team needs operational visibility into question topics, user satisfaction, and AI unit costs. **Alumnx Pulse** delivers a WhatsApp-style web chat backed by (1) Hybrid RAG over the official Alumnx Knowledge Base with strict abstention, (2) a read-only Alumnx Jobs MCP integration with multi-query retrieval and hybrid deterministic + LLM re-ranking (never exposing `post_job`), and (3) a live Analytics Dashboard tracking stage-wise token/USD costs and separating `Human Provided` feedback from `AI Evaluated` sentiment.

### Flowchart / Agent Steps (Plain-Text Companion to Diagram)
1. **Ingress & Auth:** User sends a chat message or uploads a PDF/DOCX resume → session auth, rate limit, and persistence in PostgreSQL.
2. **Intent Router (`gemini-3.5-flash-lite`, minimal thinking):** Classifies request into `kb_qa`, `job_search_keyword`, `resume_upload`, `resume_followup`, or `out_of_scope` and rewrites coreference follow-ups.
3. **Branch A — KB Q&A (Hybrid RAG):** Embeds query (`gemini-embedding-001`) → runs parallel `pgvector` cosine + Postgres FTS (`tsvector`) → Reciprocal Rank Fusion (Top-5) → confidence/abstention gate → grounded response with citations via `gemini-3.8-flash` (or honest abstention if absent from KB).
4. **Branch B — Resume Analysis & Job Matching (Read-Only MCP):** Validates magic bytes & size (<=5 MB) → extracts text with prompt-injection delimiters (`<UNTRUSTED_RESUME_DATA>`) → structured JSON extraction via `gemini-3.8-flash` → parallel calls strictly through an allowlisted MCP client (`search_jobs_by_resume` + 2–3 `search_jobs_by_keyword`; **`post_job` hard-blocked**) → deduplicates → deterministic + LLM hybrid re-ranking → URL integrity check → renders rich Job Cards with matched/gap skills and optional verified KB upskilling tip.
5. **Token & Cost Telemetry:** Every LLM/embedding call passes through one wrapper logging stage-wise `input`, `cached`, `output`, and `thinking` tokens plus effective-dated USD pricing snapshots (handling Jan 1, 2027 rate updates) rolled up per query and per conversation.
6. **Async Category & Sentiment Evaluation (`gemini-3.5-flash-lite`):** Post-response categorizes question type and infers conversation-level sentiment ONLY flagged as `AI_EVALUATED`, strictly separate from explicit `HUMAN_PROVIDED` ratings (`Happy` / `Neutral` / `Not happy`).

### Tools & External Integrations
- **Google Gemini API (`@google/genai`):** `gemini-3.8-flash`, `gemini-3.5-flash-lite`, `gemini-embedding-001`
- **Alumnx Jobs MCP Server (`@modelcontextprotocol/sdk`):** Read-only allowlist → `search_jobs_by_keyword`, `search_jobs_by_resume` (**`post_job` excluded & blocked**)
- **Supabase PostgreSQL + `pgvector` + FTS:** Conversations, messages, resumes (with delete purge), ranked jobs, usage events, dual-source feedback, KB chunks, effective-dated pricing
- **Document Parsing:** `unpdf` (PDF), `mammoth` (DOCX), magic-byte validation

### Security & Cost Guardrails
- `GEMINI_API_KEY` and `ALUMNX_MCP_URL` stored strictly in server-side env vars (never committed, logged, or shown in demo).
- Hard MCP allowlist + unit test blocking `post_job`.
- Prompt-injection framing on uploaded resumes + ephemeral handling + one-click resume deletion.
- Cost optimization via dual-model routing (`3.5-flash-lite` for light stages), streaming, and per-user rate limiting.
