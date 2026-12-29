import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { embedWithTelemetry, type TelemetryRecord } from "@/lib/ai/client";
import { fuseHybridResults, shouldAbstain, type FusedChunk, type RankedChunkCandidate } from "./retriever";

export interface HybridKbResult {
  chunks: FusedChunk[];
  abstained: boolean;
  telemetry: TelemetryRecord;
}

/**
 * Executes Hybrid Knowledge Base retrieval against Supabase PostgreSQL:
 * - Dense vector search (pgvector cosine similarity, Top-10)
 * - Sparse keyword search (Postgres FTS ts_rank_cd, Top-10)
 * - Reciprocal Rank Fusion (Top-K) + strict abstention gate
 */
export async function searchHybridKb(
  query: string,
  options: {
    topK?: number;
    minCosineSimilarity?: number;
    onTelemetry?: (t: TelemetryRecord) => void;
  } = {},
): Promise<HybridKbResult> {
  const topK = options.topK ?? Number(process.env.RAG_TOP_K ?? 5);
  const minCosine = options.minCosineSimilarity ?? Number(process.env.RAG_MIN_COSINE_SIMILARITY ?? 0.58);

  const { embedding, telemetry } = await embedWithTelemetry(
    query,
    "query_embedding",
    options.onTelemetry,
  );

  const db = getDb();
  const vectorLiteral = `[${embedding.join(",")}]`;

  const [vectorRows, ftsRows] = await Promise.all([
    db.execute(sql`
      SELECT id, section_path, content,
             (1 - (embedding <=> ${vectorLiteral}::vector)) AS vector_score
      FROM kb_chunks
      ORDER BY embedding <=> ${vectorLiteral}::vector
      LIMIT 10
    `),
    db.execute(sql`
      SELECT id, section_path, content,
             ts_rank_cd(fts_vector, plainto_tsquery('english', ${query})) AS fts_rank
      FROM kb_chunks
      WHERE fts_vector @@ plainto_tsquery('english', ${query})
      ORDER BY fts_rank DESC
      LIMIT 10
    `),
  ]);

  const toArray = (res: unknown): Record<string, unknown>[] => {
    if (Array.isArray(res)) return res as Record<string, unknown>[];
    if (res && typeof res === "object" && "rows" in res && Array.isArray((res as { rows: unknown }).rows)) {
      return (res as { rows: Record<string, unknown>[] }).rows;
    }
    return [];
  };

  const vectorCandidates: RankedChunkCandidate[] = toArray(vectorRows).map((r) => ({
    id: String(r.id),
    sectionPath: String(r.section_path ?? "Overview"),
    content: String(r.content ?? ""),
    vectorScore: Number(r.vector_score ?? 0),
  }));

  const ftsCandidates: RankedChunkCandidate[] = toArray(ftsRows).map((r) => ({
    id: String(r.id),
    sectionPath: String(r.section_path ?? "Overview"),
    content: String(r.content ?? ""),
    ftsRank: Number(r.fts_rank ?? 0),
  }));

  const fused = fuseHybridResults(vectorCandidates, ftsCandidates, topK);
  const abstained = shouldAbstain(fused, minCosine);

  return { chunks: fused, abstained, telemetry };
}

/**
 * Lightweight deterministic upskilling bridge: matches a job's missing skills
 * against real program topics covered in the official Alumnx KB.
 */
export function buildUpskillTip(missingSkills: string[]): string | undefined {
  if (missingSkills.length === 0) return undefined;
  const lower = missingSkills.map((s) => s.toLowerCase()).join(" ");
  const hasRag = /\b(rag|vector|embedding|retrieval|chromadb|pgvector)\b/.test(lower);
  const hasMcp = /\b(mcp|model context protocol|tool calling)\b/.test(lower);
  const hasAgents = /\b(agent|langgraph|langchain|crewai|adk|eval|observability)\b/.test(lower);

  if (hasMcp) {
    return "Alumnx AI FDE Accelerator (Week 6) covers building & securing local/remote MCP servers.";
  }
  if (hasRag) {
    return "Alumnx AI FDE Accelerator (Weeks 4–5) covers embeddings, chunking, hybrid RAG & RAG evals.";
  }
  if (hasAgents) {
    return "Alumnx AI FDE Accelerator (Weeks 2–3) covers AI agents, memory, observability, evals & guardrails.";
  }
  return undefined;
}
