export interface RankedChunkCandidate {
  id: string;
  sectionPath: string;
  content: string;
  vectorScore?: number; // cosine similarity in [0, 1]
  ftsRank?: number; // ts_rank_cd score >= 0
}

export interface FusedChunk extends RankedChunkCandidate {
  rrfScore: number;
}

/**
 * Reciprocal Rank Fusion (RRF) combining dense vector search + sparse keyword search.
 * Formula: score(d) = sum(1 / (k + rank_i(d)))
 */
export function fuseHybridResults(
  vectorResults: RankedChunkCandidate[],
  ftsResults: RankedChunkCandidate[],
  topK: number = 5,
  rrfK: number = 60,
): FusedChunk[] {
  const byId = new Map<string, FusedChunk>();

  vectorResults.forEach((item, index) => {
    const contribution = 1 / (rrfK + index + 1);
    const existing = byId.get(item.id);
    if (existing) {
      existing.rrfScore += contribution;
      existing.vectorScore = item.vectorScore;
    } else {
      byId.set(item.id, { ...item, rrfScore: contribution });
    }
  });

  ftsResults.forEach((item, index) => {
    const contribution = 1 / (rrfK + index + 1);
    const existing = byId.get(item.id);
    if (existing) {
      existing.rrfScore += contribution;
      existing.ftsRank = item.ftsRank;
    } else {
      byId.set(item.id, { ...item, rrfScore: contribution });
    }
  });

  return Array.from(byId.values())
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, topK);
}

/**
 * Abstention gate prevents hallucinations when the Knowledge Base has no strong match.
 */
export function shouldAbstain(
  fusedChunks: FusedChunk[],
  minCosineSimilarity: number = 0.58,
): boolean {
  if (fusedChunks.length === 0) return true;

  const bestVectorScore = Math.max(
    0,
    ...fusedChunks.map((chunk) => chunk.vectorScore ?? 0),
  );
  const hasStrongKeywordMatch = fusedChunks.some((chunk) => (chunk.ftsRank ?? 0) > 0);

  return bestVectorScore < minCosineSimilarity && !hasStrongKeywordMatch;
}
