# DEMO-VIDEO-SCRIPT.md — 2m 45s Explanation Video

**Target Length:** `2:35 – 2:55` (strictly inside the PDF's **2 to 3 minute** requirement!)  
**Goal (15 pts):** Prove you understood Alumnx AI Labs' problem as an FDE, show **all 3 scopes working live** on the deployed URL, explain the architecture & key technical decisions simply, and highlight security + cost tracking.

> **Before Recording:** Turn OFF notifications, close tabs with `.env` / Vercel settings / Alumnx MCP popup, zoom browser to `110%`, and use a **synthetic resume** (`Aarav_Sharma_Synthetic_AI_Resume.pdf`).

---

## Timestamped Script & Shot List

### `0:00 – 0:20` | Hook & Customer Problem (FDE Framing)
- **Screen:** Split slide or `README.md` top banner → quick switch to live deployed app URL.
- **Say:** *"Hi, I'm [Your Name], and I built **Alumnx Pulse** for Alumnx AI Labs. Think of the two challenges Alumnx faces: learners want instant, trustworthy answers about programs plus jobs matching their resume — and the Alumnx team needs visibility into what learners ask, how they feel, and what AI costs. Alumnx Pulse solves all three in one deployed web app."*

### `0:20 – 0:55` | Scope 1: Grounded WhatsApp Chat + Cost Tracking
- **Screen:** Live WhatsApp-style chat on the deployed URL.
- **Actions:**
  1. Show chat history sidebar (persistence across sessions).
  2. Ask a real KB question (*"What programs does Alumnx AI Labs offer?"*) → follow-up (*"Who founded it?"*) — show citations + streaming reply.
  3. Ask an out-of-scope question (*"What is Alumnx's 2029 revenue?"*) → show graceful **abstention** (zero hallucination!).
  4. Click the expandable **Tokens & Cost Pill** → show stage-wise input, output, thinking tokens, and exact USD cost for both query & conversation.
- **Say:** *"Notice answers come strictly from the official Alumnx Knowledge Base via hybrid vector plus full-text search — and when something isn't in the KB, it honestly says so. Every reply tracks stage-wise input, output, thinking tokens, and date-aware USD cost."*

### `0:55 – 1:40` | Scope 2: Resume Upload + Smart MCP Job Matching
- **Screen:** Same chat thread.
- **Actions:**
  1. Upload synthetic PDF resume via paperclip → show WhatsApp document bubble.
  2. Show extracted skill summary + ranked **Job Cards** (`Match %`, *"Why it fits"*, Matched Skills, Gap Skills, optional verified KB upskilling tip).
  3. Click **`View Job ↗`** briefly to prove the real portal link works.
  4. Ask follow-up: *"Which key skills should I highlight for these roles?"*
  5. Point out the **"Delete Resume Data"** button.
- **Say:** *"Uploading a PDF or DOCX extracts structured skills and queries the Alumnx Jobs MCP server directly from our backend — strictly read-only, with `post_job` hard-blocked. Instead of dumping raw `search_jobs_by_resume` results, we combine multi-query keyword searches, deduplicate, score deterministically, and re-rank with Gemini for explainable match cards and verified portal links."*

### `1:40 – 2:15` | Scope 3: Analytics Dashboard, Feedback & AI Sentiment
- **Screen:** Click `Not happy` / `Happy` button on one chat reply → switch to `/dashboard`.
- **Actions:**
  1. Show KPI cards (Conversations, Queries, Tokens, Estimated Cost).
  2. Show Question Types bar chart & Sentiment Distribution donut.
  3. Highlight **`Human Provided` vs `AI Evaluated`** chart + toggle filter (`Human Only` → `AI Only`).
  4. Show Token & Cost Trend + Stage-Wise Cost Breakdown.
  5. Click a row in **Recent Conversations** to open the turn-by-turn drill-down drawer.
- **Say:** *"Every reply lets users submit explicit feedback — `Happy`, `Neutral`, or `Not happy`. When they don't, `Gemini 3.5 Flash-Lite` evaluates conversation context asynchronously. The dashboard clearly separates **Human Provided** from **AI Evaluated** sentiment, alongside question categories, cost trends, and full conversation drill-downs."*

### `2:15 – 2:45` | Architecture, Technical Decisions & Security
- **Screen:** Show clean Mermaid flowchart from `ARCHITECTURE.md` (5–10 sec) → close on `README.md` / repo.
- **Say:** *"Under the hood, it's a single type-safe Next.js + Supabase `pgvector` app deployed on Vercel — zero CORS or cold-start mismatches. We route lightweight tasks like intent routing and sentiment to `Gemini 3.5 Flash-Lite` and complex RAG and re-ranking to `Gemini 3.8 Flash` to keep cost per chat under half a cent. API keys and the MCP link live strictly in env vars, resume uploads are validated by magic bytes with prompt-injection guards, and `post_job` is blocked and unit-tested. Thank you for watching!"*

---

## Post-Recording Verification Checklist
- [ ] Duration is between **2:00 and 3:00**
- [ ] Audio is clear, crisp, minimal background noise
- [ ] Zero `.env` files, API keys (`AIza...`), or personal `api.alumnx.com/mcp/...` URLs visible in ANY frame
- [ ] Only synthetic or personal resume visible
- [ ] Link set to **Unlisted** (YouTube) or **Anyone with link can view** (Loom/Drive) — test in Incognito!
