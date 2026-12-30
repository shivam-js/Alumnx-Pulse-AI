import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { embedWithTelemetry, type TelemetryRecord } from "@/lib/ai/client";
import { fuseHybridResults, shouldAbstain, type FusedChunk, type RankedChunkCandidate } from "./retriever";

export interface HybridKbResult {
  chunks: FusedChunk[];
  abstained: boolean;
  telemetry: TelemetryRecord;
}

const FTS_STOPWORDS = new Set([
  "what", "are", "the", "for", "and", "with", "that", "this", "from", "about",
  "does", "will", "can", "could", "would", "should", "have", "has", "been",
  "into", "your", "their", "they", "how", "when", "where", "which", "who",
  "tell", "give", "share", "please", "need", "know", "all", "any", "full",
  "complete", "details", "info", "information", "program", "programs",
]);

const MULTI_INTENT_TOPICS: readonly RegExp[] = [
  /\b(prereq|prerequisite|eligib|background|experience needed|who can join)\b/i,
  /\b(curriculum|syllabus|week \d|weeks|topic|topics|schedule|timing|timetable)\b/i,
  /\b(date|dates|cohort|start|end|demo day|duration|when)\b/i,
  /\b(fee|fees|cost|price|gst|plan|plans|standard)\b/i,
  /\b(career|placement|referral|mock interview|job guarantee|support)\b/i,
  /\b(mentor|mentorship|vijender|founder|story|stories|alumni)\b/i,
];

/**
 * Detects multi-part KB questions (e.g., asking prerequisites + curriculum + dates + placement at once)
 * so retrieval can safely widen topK from 5 -> 8 instead of clipping essential sections.
 */
export function isMultiIntentKbQuery(query: string): boolean {
  const hits = MULTI_INTENT_TOPICS.reduce((n, re) => (re.test(query) ? n + 1 : n), 0);
  return hits >= 2;
}

/**
 * Builds a safe, sanitized OR-based Postgres tsquery string (alphanumeric tokens only)
 * for fallback FTS when strict AND `plainto_tsquery` returns too few matches on multi-part questions.
 */
export function buildFlexibleFtsQuery(query: string): string | null {
  const tokens = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !FTS_STOPWORDS.has(t)),
    ),
  ).slice(0, 8);

  if (tokens.length < 2) return null;
  return tokens.join(" | ");
}

/**
 * Executes Hybrid Knowledge Base retrieval against Supabase PostgreSQL:
 * - Dense vector search (pgvector cosine similarity, Top-10)
 * - Sparse keyword search (Postgres FTS strict AND plainto_tsquery, with safe OR fallback for multi-part queries)
 * - Reciprocal Rank Fusion (Top-K; 5 standard, 8 for multi-intent queries) + strict abstention gate
 */
export async function searchHybridKb(
  query: string,
  options: {
    topK?: number;
    minCosineSimilarity?: number;
    onTelemetry?: (t: TelemetryRecord) => void;
  } = {},
): Promise<HybridKbResult> {
  const defaultTopK = Number(process.env.RAG_TOP_K ?? 5);
  const topK = options.topK ?? (isMultiIntentKbQuery(query) ? Math.max(defaultTopK, 8) : defaultTopK);
  const minCosine = options.minCosineSimilarity ?? Number(process.env.RAG_MIN_COSINE_SIMILARITY ?? 0.58);

  const { embedding, telemetry } = await embedWithTelemetry(
    query,
    "query_embedding",
    options.onTelemetry,
  );

  const db = getDb();
  const vectorLiteral = `[${embedding.join(",")}]`;
  const orQuery = buildFlexibleFtsQuery(query);

  const [vectorRows, strictFtsRows] = await Promise.all([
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

  let ftsRaw = toArray(strictFtsRows);
  // Fallback ONLY for multi-intent queries when strict AND plainto_tsquery returns < 3 hits
  if (ftsRaw.length < 3 && isMultiIntentKbQuery(query) && orQuery) {
    const flexRows = await db.execute(sql`
      SELECT id, section_path, content,
             ts_rank_cd(fts_vector, to_tsquery('english', ${orQuery})) AS fts_rank
      FROM kb_chunks
      WHERE fts_vector @@ to_tsquery('english', ${orQuery})
      ORDER BY fts_rank DESC
      LIMIT 10
    `);
    ftsRaw = toArray(flexRows);
  }

  const vectorCandidates: RankedChunkCandidate[] = toArray(vectorRows).map((r) => ({
    id: String(r.id),
    sectionPath: String(r.section_path ?? "Overview"),
    content: String(r.content ?? ""),
    vectorScore: Number(r.vector_score ?? 0),
  }));

  const ftsCandidates: RankedChunkCandidate[] = ftsRaw.map((r) => ({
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
