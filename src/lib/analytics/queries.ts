import { sql } from "drizzle-orm";
import { getDb } from "@/db";

export interface AnalyticsFilter {
  days: number;
  source?: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED";
  userId?: string;
}

function toRows(res: unknown): Record<string, unknown>[] {
  if (Array.isArray(res)) return res as Record<string, unknown>[];
  if (res && typeof res === "object" && "rows" in res && Array.isArray((res as { rows: unknown }).rows)) {
    return (res as { rows: Record<string, unknown>[] }).rows;
  }
  return [];
}

export async function getOverviewKpis(days: number) {
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const [convoRes, msgRes, usageRes] = await Promise.all([
    db.execute(sql`
      SELECT COUNT(*)::int AS total_conversations
      FROM conversations
      WHERE created_at >= ${since}::timestamptz
    `),
    db.execute(sql`
      SELECT COUNT(*)::int AS total_queries
      FROM messages
      WHERE role = 'user' AND created_at >= ${since}::timestamptz
    `),
    db.execute(sql`
      SELECT
        COALESCE(SUM(input_tokens), 0)::int AS total_input_tokens,
        COALESCE(SUM(output_tokens), 0)::int AS total_output_tokens,
        COALESCE(SUM(thinking_tokens), 0)::int AS total_thinking_tokens,
        COALESCE(SUM(total_tokens), 0)::int AS total_tokens,
        COALESCE(SUM(estimated_cost_usd), 0)::float AS total_cost_usd
      FROM usage_events
      WHERE created_at >= ${since}::timestamptz
    `),
  ]);

  const c = toRows(convoRes)[0] ?? {};
  const m = toRows(msgRes)[0] ?? {};
  const u = toRows(usageRes)[0] ?? {};

  return {
    totalConversations: Number(c.total_conversations ?? 0),
    totalQueries: Number(m.total_queries ?? 0),
    totalInputTokens: Number(u.total_input_tokens ?? 0),
    totalOutputTokens: Number(u.total_output_tokens ?? 0),
    totalThinkingTokens: Number(u.total_thinking_tokens ?? 0),
    totalTokens: Number(u.total_tokens ?? 0),
    totalCostUsd: Number(u.total_cost_usd ?? 0),
  };
}

export async function getQuestionCategories(days: number) {
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const res = await db.execute(sql`
    SELECT COALESCE(question_category, 'Others') AS category, COUNT(*)::int AS count
    FROM messages
    WHERE role = 'assistant' AND created_at >= ${since}::timestamptz
    GROUP BY 1
    ORDER BY count DESC
  `);

  const rows = toRows(res);
  const total = rows.reduce((sum, r) => sum + Number(r.count ?? 0), 0);

  return rows.map((r) => ({
    category: String(r.category),
    count: Number(r.count ?? 0),
    percentage: total > 0 ? Math.round((Number(r.count ?? 0) / total) * 100) : 0,
  }));
}

export async function getSentimentAnalytics(
  days: number,
  sourceFilter: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED" = "ALL",
) {
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  // Eligible user queries in the same date range (denominator for human feedback coverage!)
  const eligibleRes = await db.execute(sql`
    SELECT COUNT(*)::int AS eligible_queries
    FROM messages
    WHERE role = 'user' AND created_at >= ${since}::timestamptz
  `);
  const eligibleQueries = Number(toRows(eligibleRes)[0]?.eligible_queries ?? 0);

  // Feedback source split (always across all sources)
  const sourceRes = await db.execute(sql`
    SELECT source, COUNT(*)::int AS count
    FROM feedback_events
    WHERE created_at >= ${since}::timestamptz
    GROUP BY source
  `);

  const sourceRows = toRows(sourceRes);
  const humanCount = Number(
    sourceRows.find((r) => r.source === "HUMAN_PROVIDED")?.count ?? 0,
  );
  const aiCount = Number(
    sourceRows.find((r) => r.source === "AI_EVALUATED")?.count ?? 0,
  );
  const totalSource = humanCount + aiCount;
  const humanCoveragePercent =
    eligibleQueries > 0 ? Number(((humanCount / eligibleQueries) * 100).toFixed(1)) : 0;
  const aiCoveragePercent =
    eligibleQueries > 0 ? Number(((aiCount / eligibleQueries) * 100).toFixed(1)) : 0;

  // Sentiment distribution respecting active filter
  const distRes =
    sourceFilter === "ALL"
      ? await db.execute(sql`
          WITH effective AS (
            SELECT DISTINCT ON (message_id)
              message_id, sentiment, source
            FROM feedback_events
            WHERE created_at >= ${since}::timestamptz AND message_id IS NOT NULL
            ORDER BY message_id, CASE WHEN source = 'HUMAN_PROVIDED' THEN 0 ELSE 1 END, created_at DESC
          )
          SELECT sentiment, COUNT(*)::int AS count
          FROM effective
          GROUP BY sentiment
        `)
      : await db.execute(sql`
          SELECT sentiment, COUNT(*)::int AS count
          FROM feedback_events
          WHERE created_at >= ${since}::timestamptz AND source = ${sourceFilter}
          GROUP BY sentiment
        `);

  const distRows = toRows(distRes);
  const distMap = new Map(distRows.map((r) => [String(r.sentiment), Number(r.count ?? 0)]));
  const happy = distMap.get("HAPPY") ?? 0;
  const neutral = distMap.get("NEUTRAL") ?? 0;
  const notHappy = distMap.get("NOT_HAPPY") ?? 0;
  const totalDist = happy + neutral + notHappy;

  // Agreement rate when BOTH human & AI exist on the same message
  const agreeRes = await db.execute(sql`
    SELECT
      COUNT(*)::int AS compared,
      SUM(CASE WHEN h.sentiment = a.sentiment THEN 1 ELSE 0 END)::int AS agreed
    FROM feedback_events h
    JOIN feedback_events a
      ON h.message_id = a.message_id
     AND h.source = 'HUMAN_PROVIDED'
     AND a.source = 'AI_EVALUATED'
    WHERE h.created_at >= ${since}::timestamptz
  `);
  const agreeRow = toRows(agreeRes)[0] ?? {};
  const compared = Number(agreeRow.compared ?? 0);
  const agreed = Number(agreeRow.agreed ?? 0);

  return {
    distribution: [
      {
        label: "Happy",
        key: "HAPPY",
        count: happy,
        percentage: totalDist > 0 ? Math.round((happy / totalDist) * 100) : 0,
      },
      {
        label: "Neutral",
        key: "NEUTRAL",
        count: neutral,
        percentage: totalDist > 0 ? Math.round((neutral / totalDist) * 100) : 0,
      },
      {
        label: "Not happy",
        key: "NOT_HAPPY",
        count: notHappy,
        percentage: totalDist > 0 ? Math.round((notHappy / totalDist) * 100) : 0,
      },
    ],
    totalResponses: totalDist,
    coverage: {
      eligibleQueries,
      humanCount,
      aiCount,
      humanCoveragePercent,
      aiCoveragePercent,
    },
    sources: [
      {
        source: "Human Provided",
        key: "HUMAN_PROVIDED",
        count: humanCount,
        percentage: totalSource > 0 ? Math.round((humanCount / totalSource) * 100) : 0,
      },
      {
        source: "AI Evaluated",
        key: "AI_EVALUATED",
        count: aiCount,
        percentage: totalSource > 0 ? Math.round((aiCount / totalSource) * 100) : 0,
      },
    ],
    agreement: {
      compared,
      agreed,
      ratePercent: compared > 0 ? Math.round((agreed / compared) * 100) : null,
    },
  };
}

export async function getCostTrends(days: number) {
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const [trendRes, stageRes] = await Promise.all([
    db.execute(sql`
      SELECT
        TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
        COALESCE(SUM(total_tokens), 0)::int AS tokens,
        COALESCE(SUM(estimated_cost_usd), 0)::float AS cost_usd
      FROM usage_events
      WHERE created_at >= ${since}::timestamptz
      GROUP BY 1
      ORDER BY 1 ASC
    `),
    db.execute(sql`
      SELECT
        stage,
        COALESCE(SUM(input_tokens), 0)::int AS input_tokens,
        COALESCE(SUM(output_tokens + thinking_tokens), 0)::int AS output_tokens,
        COALESCE(SUM(total_tokens), 0)::int AS total_tokens,
        COALESCE(SUM(estimated_cost_usd), 0)::float AS cost_usd,
        COUNT(*)::int AS calls
      FROM usage_events
      WHERE created_at >= ${since}::timestamptz
      GROUP BY stage
      ORDER BY cost_usd DESC
    `),
  ]);

  const byStage = toRows(stageRes).map((r) => ({
    stage: String(r.stage),
    inputTokens: Number(r.input_tokens ?? 0),
    outputTokens: Number(r.output_tokens ?? 0),
    totalTokens: Number(r.total_tokens ?? 0),
    costUsd: Number(Number(r.cost_usd ?? 0).toFixed(8)),
    calls: Number(r.calls ?? 0),
  }));
  const stageTotalUsd = Number(
    byStage.reduce((sum, s) => sum + s.costUsd, 0).toFixed(8),
  );

  return {
    trend: toRows(trendRes).map((r) => ({
      day: String(r.day),
      tokens: Number(r.tokens ?? 0),
      costUsd: Number(Number(r.cost_usd ?? 0).toFixed(8)),
    })),
    byStage,
    stageTotalUsd,
  };
}

export async function getRecentConversations(
  days: number,
  sourceFilter: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED" = "ALL",
  limit: number = 25,
) {
  const db = getDb();
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

  const res = await db.execute(sql`
    WITH first_q AS (
      SELECT DISTINCT ON (conversation_id)
        conversation_id, content AS sample_question
      FROM messages
      WHERE role = 'user'
      ORDER BY conversation_id, created_at ASC
    ),
    best_cat AS (
      SELECT DISTINCT ON (conversation_id)
        conversation_id, question_category
      FROM messages
      WHERE role = 'assistant' AND question_category IS NOT NULL
      ORDER BY
        conversation_id,
        CASE WHEN question_category <> 'Others' THEN 0 ELSE 1 END,
        created_at ASC
    ),
    latest_fb AS (
      SELECT DISTINCT ON (conversation_id)
        conversation_id, sentiment, source, rationale, confidence
      FROM feedback_events
      ${sourceFilter === "ALL" ? sql`` : sql`WHERE source = ${sourceFilter}`}
      ORDER BY conversation_id, CASE WHEN source = 'HUMAN_PROVIDED' THEN 0 ELSE 1 END, created_at DESC
    )
    SELECT
      c.id,
      c.title,
      COALESCE(fq.sample_question, c.title) AS sample_question,
      COALESCE(c.primary_category, bc.question_category, 'Others') AS category,
      lf.sentiment,
      lf.source AS sentiment_source,
      lf.rationale AS sentiment_rationale,
      lf.confidence AS sentiment_confidence,
      c.total_input_tokens,
      c.total_output_tokens,
      c.total_thinking_tokens,
      c.total_cost_usd::float AS total_cost_usd,
      c.last_message_at
    FROM conversations c
    LEFT JOIN first_q fq ON fq.conversation_id = c.id
    LEFT JOIN best_cat bc ON bc.conversation_id = c.id
    LEFT JOIN latest_fb lf ON lf.conversation_id = c.id
    WHERE c.last_message_at >= ${since}::timestamptz
    ${sourceFilter === "ALL" ? sql`` : sql`AND lf.source = ${sourceFilter}`}
    ORDER BY c.last_message_at DESC
    LIMIT ${limit}
  `);

  return toRows(res).map((r) => ({
    id: String(r.id),
    title: String(r.title),
    sampleQuestion: String(r.sample_question ?? ""),
    category: String(r.category ?? "Others"),
    sentiment: r.sentiment ? String(r.sentiment) : null,
    sentimentSource: r.sentiment_source ? String(r.sentiment_source) : null,
    sentimentRationale: r.sentiment_rationale ? String(r.sentiment_rationale) : null,
    sentimentConfidence: r.sentiment_confidence ? Number(r.sentiment_confidence) : null,
    inputTokens: Number(r.total_input_tokens ?? 0),
    outputTokens: Number(r.total_output_tokens ?? 0),
    thinkingTokens: Number(r.total_thinking_tokens ?? 0),
    costUsd: Number(r.total_cost_usd ?? 0),
    lastMessageAt: String(r.last_message_at),
  }));
}
