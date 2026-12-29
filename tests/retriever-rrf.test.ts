import { describe, expect, it } from "vitest";
import { chunkKnowledgeBaseMarkdown } from "@/lib/rag/chunker";
import { fuseHybridResults, shouldAbstain } from "@/lib/rag/retriever";

describe("Hybrid RAG Chunker, RRF Fusion & Abstention Gate", () => {
  it("preserves heading breadcrumbs in chunked KB Markdown", () => {
    const md = `# Alumnx AI Labs\nOverview text.\n## Programs\n### AI FDE\nHands-on program details.`;
    const chunks = chunkKnowledgeBaseMarkdown(md);

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks.some((c) => c.sectionPath === "Alumnx AI Labs > Programs > AI FDE")).toBe(true);
    expect(chunks.every((c) => c.contentHash.length === 64)).toBe(true);
  });

  it("boosts chunks appearing in both vector and FTS results via RRF", () => {
    const vector = [
      { id: "a", sectionPath: "S1", content: "only vector", vectorScore: 0.85 },
      { id: "b", sectionPath: "S2", content: "in both", vectorScore: 0.8 },
    ];
    const fts = [
      { id: "c", sectionPath: "S3", content: "only fts", ftsRank: 0.9 },
      { id: "b", sectionPath: "S2", content: "in both", ftsRank: 0.7 },
    ];

    const fused = fuseHybridResults(vector, fts, 3);
    expect(fused[0]?.id).toBe("b");
    expect(fused.length).toBe(3);
  });

  it("abstains when retrieval results are empty or below cosine threshold with no FTS hit", () => {
    expect(shouldAbstain([])).toBe(true);
    expect(
      shouldAbstain(
        [{ id: "x", sectionPath: "S", content: "weak", vectorScore: 0.42, ftsRank: 0, rrfScore: 0.01 }],
        0.58,
      ),
    ).toBe(true);
  });

  it("does not abstain when vector similarity or exact keyword match is strong", () => {
    expect(
      shouldAbstain(
        [{ id: "x", sectionPath: "S", content: "strong", vectorScore: 0.75, ftsRank: 0, rrfScore: 0.016 }],
        0.58,
      ),
    ).toBe(false);
    expect(
      shouldAbstain(
        [{ id: "y", sectionPath: "S", content: "exact kw", vectorScore: 0.5, ftsRank: 0.3, rrfScore: 0.016 }],
        0.58,
      ),
    ).toBe(false);
  });
});
