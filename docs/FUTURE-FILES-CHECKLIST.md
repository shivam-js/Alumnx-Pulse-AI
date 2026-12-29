# Future Source-Code Directory Blueprint — Alumnx Pulse

Every file we will create once implementation begins on Day 2, organized cleanly by responsibility so judges immediately recognize senior-level structure.

```text
alumnx-pulse/
├── .github/
│   └── workflows/
│       └── ci.yml                          # typecheck, lint, test, build, gitleaks
├── data/
│   ├── knowledge-base/
│   │   └── alumnx-kb.md                    # Exported official Alumnx KB doc (Day 1)
│   ├── evals/
│   │   └── kb-golden.json                  # 25-30 golden Q&A + abstention test cases
│   └── sample-resumes/                     # ONLY synthetic resumes (never real 3rd-party!)
│       └── .gitkeep
├── docs/
│   ├── ADR-001-tech-stack.md               # ✅ Created
│   ├── ARCHITECTURE-FORM-SUBMISSION.md     # ✅ Created
│   └── FUTURE-FILES-CHECKLIST.md           # ✅ Created (this file)
├── scripts/
│   ├── ingest-kb.ts                        # Heading-aware chunking + embeddings + upsert
│   ├── seed.ts                             # Effective-dated Gemini pricing + reviewer user
│   ├── eval-kb.ts                          # Golden KB accuracy & abstention benchmark
│   └── eval-jobs.ts                        # Raw MCP vs Hybrid Re-Ranker comparison
├── src/
│   ├── app/
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   ├── page.tsx                        # Landing redirect -> /chat or clean login
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx
│   │   ├── chat/
│   │   │   ├── page.tsx                    # WhatsApp-style chat workspace
│   │   │   └── [conversationId]/page.tsx   # Persistent conversation deep-link
│   │   ├── dashboard/
│   │   │   └── page.tsx                    # Scope 3 Analytics Dashboard
│   │   └── api/
│   │       ├── health/route.ts             # Boolean-only health check (no secrets!)
│   │       ├── auth/
│   │       │   ├── register/route.ts
│   │       │   ├── login/route.ts
│   │       │   ├── logout/route.ts
│   │       │   └── me/route.ts
│   │       ├── conversations/
│   │       │   ├── route.ts                # GET list, POST create
│   │       │   └── [id]/route.ts           # GET detail, PATCH rename, DELETE
│   │       ├── chat/
│   │       │   └── stream/route.ts         # SSE streaming orchestrator endpoint
│   │       ├── resumes/
│   │       │   ├── upload/route.ts         # PDF/DOCX/DOC validate + parse + MCP match
│   │       │   └── [id]/route.ts           # DELETE purge resume data
│   │       ├── feedback/
│   │       │   └── route.ts                # POST explicit HUMAN_PROVIDED rating
│   │       └── analytics/
│   │           ├── overview/route.ts       # KPI totals + period deltas
│   │           ├── categories/route.ts     # Question types breakdown
│   │           ├── sentiment/route.ts      # Sentiment + Human vs AI + agreement %
│   │           ├── costs/route.ts          # Time-series + stage-wise cost breakdown
│   │           ├── conversations/route.ts  # Paginated drill-down table
│   │           └── export/route.ts         # PII-free CSV export
│   ├── components/
│   │   ├── ui/                             # shadcn/ui primitives (button, card, dialog, etc.)
│   │   ├── chat/
│   │   │   ├── chat-shell.tsx              # Sidebar + main WhatsApp pane layout
│   │   │   ├── conversation-sidebar.tsx    # Searchable persistent chat history
│   │   │   ├── chat-header.tsx             # Avatar, status, convo cost drawer trigger
│   │   │   ├── message-bubble.tsx          # User (green + ticks) / AI (white + citations)
│   │   │   ├── document-bubble.tsx         # WhatsApp-style resume upload card
│   │   │   ├── job-card.tsx                # Match %, why it fits, skills chips, View Job ↗
│   │   │   ├── feedback-bar.tsx            # Happy / Neutral / Not happy buttons
│   │   │   ├── token-cost-pill.tsx         # Expandable per-query & stage breakdown
│   │   │   ├── chat-composer.tsx           # Input + paperclip + drag/drop + send
│   │   │   └── typing-indicator.tsx        # Stage-aware live status pill
│   │   └── dashboard/
│   │       ├── kpi-cards.tsx
│   │       ├── date-range-picker.tsx
│   │       ├── question-types-chart.tsx
│   │       ├── sentiment-donut.tsx
│   │       ├── feedback-source-chart.tsx   # Human Provided vs AI Evaluated split
│   │       ├── token-cost-trend-chart.tsx  # Dual-axis tokens + USD cost
│   │       ├── stage-cost-chart.tsx        # Stage-wise cost breakdown
│   │       ├── conversations-table.tsx     # Filterable table w/ source badges
│   │       └── conversation-drawer.tsx     # Turn-by-turn drill-down inspector
│   ├── db/
│   │   ├── index.ts                        # Drizzle + postgres-js client
│   │   ├── schema.ts                       # Full ERD schema + pgvector + FTS
│   │   └── migrations/                     # Generated SQL migrations
│   └── lib/
│       ├── env.ts                          # Server-only Zod-validated env loader
│       ├── auth.ts                         # Password hashing + HttpOnly JWT helpers
│       ├── rate-limit.ts                   # Sliding-window quota protection
│       ├── logger.ts                       # Structured JSON logger w/ secret/PII redaction
│       ├── ai/
│       │   ├── client.ts                   # Single @google/genai wrapper w/ auto-metering
│       │   ├── pricing.ts                  # Effective-dated rate lookup + exact USD math
│       │   ├── prompts.ts                  # Grounded KB, abstention, extraction, rerank prompts
│       │   └── schemas.ts                  # Zod JSON schemas for structured outputs
│       ├── rag/
│       │   ├── chunker.ts                  # Heading-aware Markdown chunker
│       │   ├── retriever.ts                # Hybrid vector + FTS + RRF + abstention gate
│       │   └── kb-bridge.ts                # Matches gap skills -> verified KB programs
│       ├── resume/
│       │   ├── validator.ts                # Size cap + magic-byte checks
│       │   ├── parser.ts                   # unpdf / mammoth / OLE2 .doc handling
│       │   ├── sanitizer.ts                # PII redaction + prompt-injection delimiters
│       │   └── extractor.ts                # Structured candidate profile extractor
│       ├── mcp/
│       │   ├── client.ts                   # @modelcontextprotocol/sdk + READ-ONLY allowlist
│       │   └── normalizer.ts               # Flexible schema mapper + HTTPS URL verifier
│       ├── jobs/
│       │   ├── scorer.ts                   # Deterministic weighted scoring + skill synonyms
│       │   └── rerank.ts                   # Multi-query orchestrator + dedupe + LLM rerank
│       ├── agent/
│       │   ├── orchestrator.ts             # Central request state machine
│       │   ├── router.ts                   # Intent classification + coreference rewrite
│       │   └── memory.ts                   # Recent turns + rolling summary builder
│       └── analytics/
│           ├── evaluator.ts                # Async question category + AI sentiment eval
│           └── queries.ts                  # Dashboard SQL aggregations
├── tests/
│   ├── mcp-allowlist.test.ts               # Proves post_job is hard-blocked
│   ├── pricing.test.ts                     # Proves Dec 31 vs Jan 1 cutover + thinking tokens
│   ├── retriever-rrf.test.ts               # Proves RRF fusion & abstention gate math
│   ├── resume-validator.test.ts            # Magic bytes, oversized, corrupt files
│   ├── job-scorer.test.ts                  # Deduplication, synonym matching, URL integrity
│   └── e2e/
│       └── smoke.spec.ts                   # Playwright live-flow smoke test
├── .env.example                            # ✅ Created
├── .gitignore                              # ✅ Created
├── CONTRIBUTING.md                         # ✅ Created
├── DEMO-VIDEO-SCRIPT.md                    # ✅ Created
├── EVALUATION.md                           # ✅ Created
├── README.md                               # ✅ Created
├── REQUIREMENTS.md                         # ✅ Created
├── ROADMAP.md                              # ✅ Created
├── SECURITY.md                             # ✅ Created
├── TECH-STACK.md                           # ✅ Created
├── ARCHITECTURE.md                         # ✅ Created
├── drizzle.config.ts                       # Day 2
├── next.config.ts                          # Day 2 (security headers)
├── package.json                            # Day 2
├── tailwind.config.ts                      # Day 2
└── tsconfig.json                           # Day 2 (strict: true)
```
