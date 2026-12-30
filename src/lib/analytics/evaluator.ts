import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { conversations, feedbackEvents, messages, usageEvents } from "@/db/schema";
import { generateWithTelemetry, type TelemetryRecord } from "@/lib/ai/client";
import { SENTIMENT_EVAL_PROMPT } from "@/lib/ai/prompts";
import { SentimentEvalSchema } from "@/lib/ai/schemas";
import { logger } from "@/lib/logger";

export async function persistUsageEvents(
  conversationId: string,
  messageId: string | null,
  requestId: string,
  records: TelemetryRecord[],
): Promise<void> {
  if (records.length === 0) return;
  const db = getDb();

  let addInput = 0;
  let addOutput = 0;
  let addThinking = 0;
  let addCost = 0;

  await db.insert(usageEvents).values(
    records.map((rec) => {
      addInput += rec.cost.inputTokens;
      addOutput += rec.cost.outputTokens;
      addThinking += rec.cost.thinkingTokens;
      addCost += rec.cost.estimatedCostUsd;

      return {
        conversationId,
        messageId,
        requestId,
        stage: rec.stage,
        modelId: rec.cost.modelId,
        inputTokens: rec.cost.inputTokens,
        cachedTokens: rec.cost.cachedTokens,
        outputTokens: rec.cost.outputTokens,
        thinkingTokens: rec.cost.thinkingTokens,
        totalTokens: rec.cost.totalTokens,
        inputRatePerM: rec.cost.inputRatePerM.toFixed(6),
        cachedRatePerM: rec.cost.cachedRatePerM.toFixed(6),
        outputRatePerM: rec.cost.outputRatePerM.toFixed(6),
        estimatedCostUsd: rec.cost.estimatedCostUsd.toFixed(8),
        latencyMs: rec.latencyMs,
        status: rec.status,
      };
    }),
  );

  await db
    .update(conversations)
    .set({
      totalInputTokens: sql`${conversations.totalInputTokens} + ${addInput}`,
      totalOutputTokens: sql`${conversations.totalOutputTokens} + ${addOutput}`,
      totalThinkingTokens: sql`${conversations.totalThinkingTokens} + ${addThinking}`,
      totalCostUsd: sql`${conversations.totalCostUsd} + ${addCost.toFixed(8)}::numeric`,
      lastMessageAt: new Date(),
    })
    .where(eq(conversations.id, conversationId));
}

/**
 * Post-response AI-based sentiment evaluation + question categorization.
 * Runs on GEMINI_LITE_MODEL (default gemini-3.5-flash-lite, minimal thinking) and strictly writes source='AI_EVALUATED'.
 * NEVER overwrites explicit HUMAN_PROVIDED feedback!
 */
export async function evaluateConversationSentimentAsync(
  conversationId: string,
  assistantMessageId: string,
  requestId: string,
): Promise<void> {
  try {
    const db = getDb();
    const recent = await db
      .select({ role: messages.role, content: messages.content })
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(desc(messages.createdAt))
      .limit(8);

    const transcript = recent
      .reverse()
      .map((m) => `${m.role.toUpperCase()}: ${m.content.slice(0, 500)}`)
      .join("\n\n");

    const telemetryRecords: TelemetryRecord[] = [];
    const { text } = await generateWithTelemetry({
      stage: "sentiment_eval",
      model: process.env.GEMINI_LITE_MODEL || undefined,
      systemInstruction: SENTIMENT_EVAL_PROMPT,
      contents: transcript,
      temperature: 0.1,
      maxOutputTokens: 300,
      responseMimeType: "application/json",
      thinkingLevel: "minimal",
      onTelemetry: (t) => telemetryRecords.push(t),
    });

    await persistUsageEvents(conversationId, assistantMessageId, requestId, telemetryRecords);

    const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    const jsonSlice =
      firstBrace !== -1 && lastBrace > firstBrace
        ? cleaned.slice(firstBrace, lastBrace + 1)
        : cleaned;
    const rawObj = JSON.parse(jsonSlice) as Record<string, unknown>;
    const normalized = {
      ...rawObj,
      sentiment:
        typeof rawObj.sentiment === "string"
          ? rawObj.sentiment.trim().toUpperCase().replace(/\s+/g, "_")
          : rawObj.sentiment,
      questionCategory: rawObj.questionCategory ?? rawObj.question_category,
    };
    const parsed = SentimentEvalSchema.safeParse(normalized);
    if (!parsed.success) {
      logger.warn("Sentiment evaluation payload failed schema validation", {
        conversationId,
        issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      });
      return;
    }

    // Remove previous AI_EVALUATED snapshot for this message (never touch HUMAN_PROVIDED!)
    await db
      .delete(feedbackEvents)
      .where(
        and(
          eq(feedbackEvents.messageId, assistantMessageId),
          eq(feedbackEvents.source, "AI_EVALUATED"),
        ),
      );

    await db.insert(feedbackEvents).values({
      conversationId,
      messageId: assistantMessageId,
      source: "AI_EVALUATED",
      sentiment: parsed.data.sentiment,
      confidence: parsed.data.confidence.toFixed(3),
      rationale: parsed.data.rationale,
    });

    await db
      .update(messages)
      .set({ questionCategory: parsed.data.questionCategory })
      .where(eq(messages.id, assistantMessageId));

    await db
      .update(conversations)
      .set({ primaryCategory: parsed.data.questionCategory })
      .where(eq(conversations.id, conversationId));
  } catch (err) {
    logger.warn("Async sentiment evaluation failed gracefully", {
      conversationId,
      error: err instanceof Error ? err.message : "unknown_eval_error",
    });
  }
}
