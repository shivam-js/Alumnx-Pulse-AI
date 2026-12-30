import { getCurrentSession } from "@/lib/auth";
import { getRecentConversations } from "@/lib/analytics/queries";

export const dynamic = "force-dynamic";

function csvCell(val: unknown): string {
  const str = String(val ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

export async function GET(req: Request) {
  const session = await getCurrentSession();
  if (!session) return new Response("Unauthorized", { status: 401 });

  const url = new URL(req.url);
  const rawDays = Number(url.searchParams.get("days") ?? 30);
  const days = Number.isFinite(rawDays) && rawDays >= 1 && rawDays <= 365 ? Math.floor(rawDays) : 30;
  const rawSource = url.searchParams.get("source") ?? "ALL";
  const source: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED" =
    rawSource === "HUMAN_PROVIDED" || rawSource === "AI_EVALUATED" ? rawSource : "ALL";
  const rows = await getRecentConversations(days, source, 500);

  const header = [
    "Conversation ID",
    "Sample Question",
    "Category",
    "Sentiment",
    "Sentiment Source",
    "Input Tokens",
    "Output Tokens",
    "Thinking Tokens",
    "Estimated Cost USD",
    "Last Message At",
  ].join(",");

  const body = rows.map((r) =>
    [
      csvCell(r.id),
      csvCell(r.sampleQuestion),
      csvCell(r.category),
      csvCell(r.sentiment ?? ""),
      csvCell(r.sentimentSource ?? ""),
      r.inputTokens,
      r.outputTokens,
      r.thinkingTokens,
      r.costUsd.toFixed(8),
      csvCell(r.lastMessageAt),
    ].join(","),
  );

  return new Response([header, ...body].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="alumnx-pulse-analytics-${days}d-${source.toLowerCase()}.csv"`,
    },
  });
}
