# RAG-CONSISTENCY-AUDIT.md — Targeted 6-Issue Investigation & Fixes

**Audited:** 30 December 2026  
**Scope:** Live-testing discrepancies across cohort dates, multi-part retrieval, schedule precision, eligibility, placement plans, and resume location/match wording.  
**Constraints honored:** Zero changes to production DB data, embeddings, schema, or gateway config; no unnecessary paid generation probes.

---

## Summary Matrix

| # | Issue | Root Cause Verified in Source | Fix Applied (Minimal & Safe) | Status |
| :---: | --- | --- | --- | :---: |
| **1** | Cohort date inconsistency (`26 Feb` vs `27 Feb`) | Regular weekday end date (`18 Jan to 26 Feb 2027`, line 113) and `Demo day is Saturday 27 Feb 2027` (line 129 & 179) sit in separate chunks of `alumnx-kb.md`; `KB_SYSTEM_PROMPT` lacked a rule keeping them distinct. | Added explicit cohort-date rule in `KB_SYSTEM_PROMPT` distinguishing final regular weekday day (`26 Feb 2027`) from separate Saturday Demo Day (`27 Feb 2027`). | **PASS** *(prompt guard + regression test; live wording pending deploy check)* |
| **2** | Multi-part retrieval inconsistency | **Empirically reproduced on Supabase (`audit-rag-issue2.mjs`):** (a) `plainto_tsquery` AND-joined all 11 words → **`topFts: []` (0 FTS hits)**; (b) `topK: 5` clipped `3. Our programs and curriculum` (GST fees) & `3.3 How we are different` (placement/referrals); (c) `KB_SYSTEM_PROMPT` told the LLM to abstain if `"only partially supported"`. | Added `isMultiIntentKbQuery()` (widens `topK: 5 → 8` only on multi-part questions) + sanitized `buildFlexibleFtsQuery()` OR fallback (when strict AND returns `< 3` hits); updated `KB_SYSTEM_PROMPT` Rule #2 to answer every supported part and mark only unsupported sub-questions unavailable. | **PASS** *(verified live retrieval: `0 → 7` FTS hits, `5 → 8` chunks covering all 4 sub-topics!)* |
| **3** | Schedule precision (`"complete daily schedule"`) | `alumnx-kb.md` documents recurring weekday/Saturday timings + weekly bullet themes (lines 119–185), **not** individual-day calendar agendas. | Added schedule-precision rule in `KB_SYSTEM_PROMPT` prohibiting calling recurring timings/themes a `"complete daily schedule"`. | **PASS** *(prompt guard + regression test)* |
| **4** | Eligibility precision | `alumnx-kb.md` line 112 states `"No prior AI experience is needed, but you should be comfortable programming"` (`1 to 8 years` target). Prompt lacked a dual-condition rule. | Added eligibility rule requiring ALL documented conditions together and forbidding unconditional eligibility promises. | **PASS** *(prompt guard + regression test)* |
| **5** | Placement support plan separation | `alumnx-kb.md` lines 196–215: Standard (`₹20,060`) & Placement Support (`₹25,000`) **both** include top-10 personal referrals, while placement training, mock interviews & Vijender's support for deserving candidates are Placement Support **only**, and employment is **not guaranteed**. | Added strict plan-separation + `"does NOT guarantee a job"` rule in `KB_SYSTEM_PROMPT`. | **PASS** *(prompt guard + regression test)* |
| **6** | Resume `"preferred location"` & `% match` wording | **Found exact bug in `RESUME_EXTRACTION_PROMPT`:** hardcoded few-shot example `"preferredLocations": ["Hyderabad", "Bengaluru"]` nudged lite models to copy unstated cities! `JOB_RERANK_PROMPT` & `JobCard` lacked hiring-probability disclaimer. | Changed example to `"preferredLocations": []` with explicit non-assumption rule; updated `JOB_RERANK_PROMPT` (`resumeProfile.preferredLocations` guard + `"NOT a hiring probability"`); updated `JobCard` label to **`% relevance`** (with tooltip) + honest disclaimer in `/api/resumes/upload` summary. | **PASS** *(root-cause prompt fix + UI clarity + regression test)* |

---

## Empirical Before / After Retrieval Evidence (Issue 2)

**Query:** `"What are the prerequisites, full curriculum, cohort dates, and career/placement support for the AI FDE Accelerator?"`

- **BEFORE (`plainto_tsquery`, `topK: 5`):**
  - `topFts`: **`[]`** (`0` keyword matches — strict AND required all 11 tokens in one chunk!)
  - `topVec` clipped out `3. Our programs and curriculum` (`vec: 0.7717`, ranked `#6` > `topK=5`), `3.3 How we are different`, and `2. About Vijender Pochampally`.
- **AFTER (`isMultiIntentKbQuery()` → `topK: 8` + sanitized `OR` FTS fallback):**
  1. `3.1 AI FDE Accelerator` — Two plans + job guarantee (`vec: 0.7835`, **`fts: 1.0000`**, `rrf: 0.0320`)
  2. `3.1 AI FDE Accelerator` — TA/Sat/Demo Day + Week 1–3 (`vec: 0.8107`, **`fts: 0.7000`**, `rrf: 0.0318`)
  3. `3. Our programs and curriculum` — **Programs & GST fees** (`vec: 0.7717`, **`fts: 1.0000`**, `rrf: 0.0313`)
  4. `3.1 AI FDE Accelerator` — **Prereqs + dates + timings** (`vec: 0.8164`, **`fts: 0.5000`**, `rrf: 0.0311`)
  5. `2. About Vijender Pochampally` — Placement role (`vec: 0.6919`, **`fts: 0.5000`**, `rrf: 0.0294`)
  6. `4.2 What is an FDE` (`vec: 0.6911`, `fts: 0.4000`, `rrf: 0.0286`)
  7. `3.1 AI FDE Accelerator` — Week 3–6 curriculum (`vec: 0.7935`, `rrf: 0.0159`)
  8. `3.3 How we are different` — **Placement support & top-10 referrals** (`fts: 0.7000`, `rrf: 0.0159`)

---

## Files Modified
- `src/lib/ai/prompts.ts`
- `src/lib/rag/kb-service.ts`
- `src/components/chat/job-card.tsx`
- `src/app/api/resumes/upload/route.ts`
- `tests/rag-consistency.test.ts` *(9 new regression tests)*

## Honest Accuracy Note
These fixes directly address every observed inconsistency at the source (retrieval query construction, partial-abstention wording, hardcoded few-shot location leak, and precision guardrails). LLM-generated responses are inherently probabilistic, so we **do not** claim `"100% accuracy"`; all changes are backed by automated regression tests and empirical retrieval output.
