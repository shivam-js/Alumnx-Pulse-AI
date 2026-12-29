-- Run once in Supabase SQL Editor (or Postgres superuser) before Drizzle push/migrate
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- After `npm run db:push`, add the GIN index on kb_chunks.fts_vector:
-- CREATE INDEX IF NOT EXISTS kb_chunks_fts_gin_idx ON kb_chunks USING gin (fts_vector);
