import fs from "fs";
import path from "path";
import { searchHybridKb } from "../src/lib/rag/kb-service";
import { generateWithTelemetry } from "../src/lib/ai/client";
import { KB_SYSTEM_PROMPT } from "../src/lib/ai/prompts";

interface GoldenCase {
  id: string;
  type: string;
  question: string;
  expected_keywords: string[];
  should_abstain: boolean;
}

const ABSTENTION_REGEX =
  /don['’]t have that information|not in the alumnx|not mentioned in the knowledge base|do not have information|not available in the knowledge base|cannot confirm|can['’]t answer/i;

async function runEval() {
  const goldenPath = path.resolve("data/evals/kb-golden.json");
  const cases = JSON.parse(fs.readFileSync(goldenPath, "utf8")) as GoldenCase[];

  let passed = 0;
  let abstentionCorrect = 0;
  let abstentionTotal = 0;
  let totalCostUsd = 0;

  for (const item of cases) {
    const rag = await searchHybridKb(item.question);
    let answer = "";
    let abstained = rag.abstained;

    if (rag.abstained) {
      answer =
        "I don't have that information in the Alumnx AI Labs Knowledge Base. Please ask about Alumnx programs, cohorts, founders, success stories, or career guidance.";
      totalCostUsd += rag.telemetry.cost.estimatedCostUsd;
    } else {
      const context = rag.chunks.map((c, idx) => `[Source ${idx + 1}: ${c.sectionPath}]\n${c.content}`).join("\n\n");
      const gen = await generateWithTelemetry({
        stage: "kb_generation",
        systemInstruction: KB_SYSTEM_PROMPT,
        contents: `<KB_CONTEXT>\n${context}\n</KB_CONTEXT>\n\nUser Question: ${item.question}`,
        thinkingLevel: "minimal",
        maxOutputTokens: 1500,
      });
      answer = gen.text;
      abstained = ABSTENTION_REGEX.test(answer);
      totalCostUsd += rag.telemetry.cost.estimatedCostUsd + gen.telemetry.cost.estimatedCostUsd;
    }

    let ok = false;
    if (item.should_abstain) {
      abstentionTotal += 1;
      ok = abstained;
      if (ok) abstentionCorrect += 1;
    } else {
      const lower = answer.toLowerCase();
      const matched = item.expected_keywords.filter((kw) => lower.includes(kw.toLowerCase()));
      const ratio = item.expected_keywords.length > 0 ? matched.length / item.expected_keywords.length : 1;
      ok = ratio >= 0.6;
    }

    if (ok) passed += 1;
    console.log(
      `[${ok ? "PASS" : "FAIL"}] ${item.id} (${item.type}) — abstained=${abstained} | ${item.question}`,
    );
    if (!ok) {
      console.log(`   -> Got: ${answer.slice(0, 220).replace(/\n/g, " ")}`);
    }
  }

  console.log("\n=== KB EVALUATION SUMMARY ===");
  console.log(`Overall Accuracy: ${passed}/${cases.length} (${((passed / cases.length) * 100).toFixed(1)}%)`);
  console.log(
    `Abstention Rate: ${abstentionCorrect}/${abstentionTotal} (${abstentionTotal > 0 ? ((abstentionCorrect / abstentionTotal) * 100).toFixed(1) : "N/A"}%)`,
  );
  console.log(`Total Eval Cost (USD): $${totalCostUsd.toFixed(6)}`);
  process.exit(0);
}

runEval().catch((err) => {
  console.error("Eval failed:", err);
  process.exit(1);
});
