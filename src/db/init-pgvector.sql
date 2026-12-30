-- Run once in Supabase SQL Editor (or Postgres superuser) before `npx drizzle-kit push`
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Note: Both `kb_chunks_embedding_hnsw_idx` (HNSW cosine) and `kb_chunks_fts_gin_idx` (GIN tsvector)
-- are declared directly in src/db/schema.ts and created automatically by `npx drizzle-kit push`.
