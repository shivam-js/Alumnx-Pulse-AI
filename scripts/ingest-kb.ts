import fs from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import { getDb } from "../src/db";
import { kbChunks, kbDocuments } from "../src/db/schema";
import { chunkKnowledgeBaseMarkdown, sha256Hex } from "../src/lib/rag/chunker";
import { embedWithTelemetry } from "../src/lib/ai/client";

async function ingest() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--file");
  const filePath =
    fileIdx !== -1 && args[fileIdx + 1]
      ? path.resolve(args[fileIdx + 1]!)
      : path.resolve("data/knowledge-base/alumnx-kb.md");

  if (!fs.existsSync(filePath)) {
    throw new Error(`Knowledge Base file not found at: ${filePath}`);
  }

  const rawText = fs.readFileSync(filePath, "utf8");
  if (rawText.trim().length < 200) {
    throw new Error("Knowledge Base file appears too short / empty.");
  }

  const contentHash = sha256Hex(rawText);
  const chunks = chunkKnowledgeBaseMarkdown(rawText, {
    maxTokens: 380,
    overlapTokens: 55,
  });

  console.log(`Parsed ${chunks.length} chunks from ${path.basename(filePath)}`);
  const uniqueSections = new Set(chunks.map((c) => c.sectionPath));
  console.log(`Detected ${uniqueSections.size} unique sections:`);
  for (const s of uniqueSections) {
    console.log(`  - ${s}`);
  }

  const db = getDb();
  const [doc] = await db
    .insert(kbDocuments)
    .values({
      title: "Alumnx AI Labs — Official Company & Program Overview",
      sourceLabel: path.basename(filePath),
      version: new Date().toISOString().slice(0, 10),
      contentHash,
    })
    .onConflictDoUpdate({
      target: kbDocuments.contentHash,
      set: { ingestedAt: new Date() },
    })
    .returning();

  if (!doc) throw new Error("Failed to upsert kb_documents record.");

  // Replace previous chunks for this exact document hash to keep ingestion idempotent
  await db.delete(kbChunks).where(sql`${kbChunks.documentId} = ${doc.id}`);

  let totalTokens = 0;
  let totalUsd = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const { embedding, telemetry } = await embedWithTelemetry(chunk.content, "query_embedding");
    totalTokens += telemetry.cost.inputTokens;
    totalUsd += telemetry.cost.estimatedCostUsd;

    await db.insert(kbChunks).values({
      documentId: doc.id,
      sectionPath: chunk.sectionPath,
      content: chunk.content,
      tokenCount: chunk.tokenCount,
      embedding,
      ftsVector: sql`to_tsvector('english', ${chunk.content})`,
    });

    process.stdout.write(`\rEmbedded ${i + 1}/${chunks.length} chunks...`);
  }

  console.log(
    `\nIngestion complete! Document ID: ${doc.id} | Approx embed tokens: ${totalTokens} | Est. cost: $${totalUsd.toFixed(6)}`,
  );
  process.exit(0);
}

ingest().catch((err) => {
  console.error("\nIngestion failed:", err);
  process.exit(1);
});
