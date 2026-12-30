/**
 * Phase 6 — Live Hybrid RAG Verification via Official Alumnx Gateway + Supabase pgvector/GIN.
 * Minimal credit footprint: 3 embedding queries (~30 input tokens total = < $0.00001).
 * Usage: node --env-file=.env.local --import tsx scripts/verify-rag.ts
 */
import { sql } from "drizzle-orm";
import { getDb } from "../src/db";
import { searchHybridKb } from "../src/lib/rag/kb-service";

async function main() {
  const db = getDb();
  const statsRes = await db.execute(sql`
    SELECT
      count(*)::int AS total_chunks,
      count(fts_vector)::int AS non_null_fts,
      count(embedding)::int AS non_null_embeddings,
      (SELECT vector_dims(embedding) FROM kb_chunks LIMIT 1) AS vector_dim,
      (SELECT count(DISTINCT section_path)::int FROM kb_chunks) AS unique_sections
    FROM kb_chunks
  `);
  const indexRes = await db.execute(sql`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'kb_chunks'
    ORDER BY indexname
  `);

  const queries = [
    { label: "exact_factual", query: "Who founded Alumnx AI Labs and what is his background?" },
    { label: "paraphrased_fee", query: "How much does the AI FDE Accelerator program cost and when does it start?" },
    { label: "out_of_scope", query: "Book me a flight ticket from Hyderabad to Tokyo tomorrow morning" },
  ];

  const results = [];
  for (const item of queries) {
    const started = Date.now();
    const res = await searchHybridKb(item.query);
    results.push({
      label: item.label,
      query: item.query,
      provider: res.telemetry.provider,
      embedModel: res.telemetry.servedModel,
      totalLatencyMs: Date.now() - started,
      embedLatencyMs: res.telemetry.latencyMs,
      abstained: res.abstained,
      topChunks: res.chunks.slice(0, 3).map((c) => ({
        sectionPath: c.sectionPath,
        vectorScore: c.vectorScore !== undefined ? Number(c.vectorScore.toFixed(4)) : null,
        ftsRank: c.ftsRank !== undefined ? Number(c.ftsRank.toFixed(4)) : null,
        rrfScore: Number(c.rrfScore.toFixed(4)),
      })),
    });
  }

  console.log(
    JSON.stringify(
      {
        stats: statsRes,
        indexes: indexRes,
        retrievalTests: results,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("RAG verify failed:", err instanceof Error ? err.message : "unknown_error");
  process.exit(1);
});
