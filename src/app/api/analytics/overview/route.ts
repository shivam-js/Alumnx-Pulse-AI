import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import {
  getCostTrends,
  getOverviewKpis,
  getQuestionCategories,
  getRecentConversations,
  getSentimentAnalytics,
} from "@/lib/analytics/queries";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const rawDays = Number(url.searchParams.get("days") ?? 30);
  const days = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.floor(rawDays) : 30;
  const rawSource = url.searchParams.get("source") ?? "ALL";
  const source: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED" =
    rawSource === "HUMAN_PROVIDED" || rawSource === "AI_EVALUATED" ? rawSource : "ALL";

  try {
    const [kpis, categories, sentiment, costs, recentConversations] = await Promise.all([
      getOverviewKpis(days),
      getQuestionCategories(days),
      getSentimentAnalytics(days, source),
      getCostTrends(days),
      getRecentConversations(days, source, 30),
    ]);

    return NextResponse.json({
      days,
      sourceFilter: source,
      kpis,
      categories,
      sentiment,
      costs,
      recentConversations,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? "Analytics query failed. Verify DATABASE_URL and run schema push."
            : "Database error.",
      },
      { status: 500 },
    );
  }
}
