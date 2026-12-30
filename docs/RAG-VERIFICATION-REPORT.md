# RAG-VERIFICATION-REPORT.md — Hybrid Retrieval via Official Gateway

**Verified:** 30 December 2026  
**Script:** [`scripts/verify-rag.ts`](../scripts/verify-rag.ts)  
**Provider:** `gateway` (`https://fde-talent-hunt-geminikeys.onrender.com`)  
**Embedding Model:** `gemini-embedding-001` (`768`-dim)

---

## 1. Index & Corpus State (Supabase PostgreSQL `ap-northeast-1`)

| Check | Measured Value |
| --- | --- |
| Total chunks (`kb_chunks`) | `34` (`24` unique section breadcrumbs) |
| Non-null `fts_vector` rows | **`34 / 34` (100%)** |
| Non-null `embedding` rows | **`34 / 34` (100%)** |
| Vector dimensionality | **`768`** (matches gateway `gemini-embedding-001`) |
| Vector index | `kb_chunks_embedding_hnsw_idx` (`USING hnsw (embedding vector_cosine_ops)`) — **LIVE** |
| Full-text index | `kb_chunks_fts_gin_idx` (`USING gin (fts_vector)`) — **LIVE** |
| Re-embedding required? | **No** — identical model (`gemini-embedding-001`) & dimension (`768`) confirmed |

---

## 2. Live Retrieval Tests (Official Gateway Embeddings)

| Test Case | Query | Embed / Total Latency | Top #1 Retrieved Chunk | Vector Score | FTS Rank | RRF Score | Abstained |
| --- | --- | :---: | --- | :---: | :---: | :---: | :---: |
| **`exact_factual`** | *"Who founded Alumnx AI Labs and what is his background?"* | `728 ms` / `2,258 ms` | `2. About Vijender Pochampally` | `0.7443` | `0.0048` | **`0.0325`** | `false` |
| **`paraphrased_fee`** | *"How much does the AI FDE Accelerator program cost and when does it start?"* | `686 ms` / `989 ms` | `3. Our programs and curriculum > 3.1 AI FDE Accelerator` | `0.7465` | `null` | `0.0164` | `false` |
| **`out_of_scope`** | *"Book me a flight ticket from Hyderabad to Tokyo tomorrow morning"* | `722 ms` / `1,152 ms` | `6. FDE Talent Hunt` | **`0.5090`** | `null` | `0.0164` | **`true`** |

### Key Observation
In **`exact_factual`**, `1. About Alumnx AI Labs` scored slightly higher on pure vector similarity (`0.7528`), **but** RRF correctly boosted **`2. About Vijender Pochampally`** (`0.7443` vector + `0.0048` FTS → **`0.0325`** RRF) to `#1` — directly proving hybrid fusion adds real ranking precision over vector-only search!

In **`out_of_scope`**, maximum cosine similarity was `0.5090` (`< 0.58` threshold) with zero FTS match, cleanly triggering strict abstention (`abstained: true`) with zero LLM generation cost!
