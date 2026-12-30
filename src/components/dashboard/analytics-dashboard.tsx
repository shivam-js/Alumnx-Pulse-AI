"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeft,
  Calendar,
  Coins,
  Download,
  Frown,
  Home,
  Layers,
  Meh,
  MessageSquare,
  MessagesSquare,
  RefreshCw,
  Smile,
  X,
} from "lucide-react";
import { cn, formatTokens, formatUsd } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useTheme } from "@/components/theme/theme-provider";

interface DashboardData {
  days: number;
  sourceFilter: "ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED";
  kpis: {
    totalConversations: number;
    totalQueries: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalThinkingTokens: number;
    totalTokens: number;
    totalCostUsd: number;
  };
  categories: { category: string; count: number; percentage: number }[];
  sentiment: {
    distribution: { label: string; key: string; count: number; percentage: number }[];
    totalResponses: number;
    coverage?: {
      eligibleQueries: number;
      humanCount: number;
      aiCount: number;
      humanCoveragePercent: number;
      aiCoveragePercent: number;
    };
    sources: { source: string; key: string; count: number; percentage: number }[];
    agreement: { compared: number; agreed: number; ratePercent: number | null };
  };
  costs: {
    trend: { day: string; tokens: number; costUsd: number }[];
    stageTotalUsd?: number;
    byStage: {
      stage: string;
      inputTokens: number;
      outputTokens: number;
      totalTokens: number;
      costUsd: number;
      calls: number;
    }[];
  };
  recentConversations: {
    id: string;
    title: string;
    sampleQuestion: string;
    category: string;
    sentiment: string | null;
    sentimentSource: string | null;
    sentimentRationale: string | null;
    sentimentConfidence: number | null;
    inputTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    costUsd: number;
    lastMessageAt: string;
  }[];
}

interface DrilldownDetail {
  conversation: { title: string; totalCostUsd: string | number };
  messages: { id: string; role: string; content: string; questionCategory?: string | null }[];
  usageEvents: {
    stage: string;
    modelId: string;
    inputTokens: number;
    outputTokens: number;
    thinkingTokens: number;
    estimatedCostUsd: string | number;
  }[];
  feedbackEvents: {
    source: string;
    sentiment: string;
    confidence?: string | null;
    rationale?: string | null;
  }[];
}

const SENTIMENT_COLORS: Record<string, string> = {
  HAPPY: "#22C55E",
  NEUTRAL: "#F59E0B",
  NOT_HAPPY: "#EF4444",
};

function SentimentChip({ sentiment }: { sentiment: string | null }) {
  if (!sentiment) return <span className="text-xs text-slate-400">Pending</span>;
  if (sentiment === "HAPPY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
        <Smile className="h-3.5 w-3.5" /> Happy
      </span>
    );
  }
  if (sentiment === "NOT_HAPPY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
        <Frown className="h-3.5 w-3.5" /> Not happy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
      <Meh className="h-3.5 w-3.5" /> Neutral
    </span>
  );
}

function SourceBadge({ source }: { source: string | null }) {
  if (!source) return <span className="text-xs text-slate-400">—</span>;
  if (source === "HUMAN_PROVIDED") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200">
        Human Provided
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200">
      AI Evaluated
    </span>
  );
}

export function AnalyticsDashboard() {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const gridStroke = isDark ? "#334155" : "#E2E8F0";
  const axisColor = isDark ? "#94A3B8" : "#64748B";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0F172A" : "#FFFFFF",
    borderColor: isDark ? "#334155" : "#E2E8F0",
    color: isDark ? "#F1F5F9" : "#0F172A",
    borderRadius: "10px",
    fontSize: "12px",
  };

  const [days, setDays] = useState(30);
  const [source, setSource] = useState<"ALL" | "HUMAN_PROVIDED" | "AI_EVALUATED">("ALL");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [drilldown, setDrilldown] = useState<DrilldownDetail | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/analytics/overview?days=${days}&source=${source}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Failed to load analytics.");
        return;
      }
      setData(json as DashboardData);
    } catch {
      setError("Network error loading dashboard.");
    } finally {
      setLoading(false);
    }
  }, [days, source]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrilldown(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function openDrilldown(convoId: string) {
    const res = await fetch(`/api/conversations/${convoId}`);
    if (!res.ok) return;
    const json = await res.json();
    setDrilldown(json as DrilldownDetail);
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 pb-16 transition-colors duration-200 dark:bg-slate-950">
      {/* Header Banner */}
      <header className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-600 text-white shadow-md dark:from-slate-900 dark:via-indigo-950 dark:to-violet-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-indigo-100">
              <Link href="/chat" className="inline-flex items-center gap-1 hover:text-white">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Chat
              </Link>
              <span>·</span>
              <Link href="/" className="inline-flex items-center gap-1 hover:text-white">
                <Home className="h-3.5 w-3.5" /> Home
              </Link>
              <span>·</span>
              <span>Alumnx AI Labs</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">
              Agent Analytics Dashboard
            </h1>
            <p className="text-xs text-indigo-100">
              User interactions, question types, Human vs AI sentiment, token usage &amp; USD cost
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs">
              <Calendar className="h-3.5 w-3.5" />
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="bg-transparent font-medium text-white outline-none"
              >
                <option value={7} className="text-slate-900">Last 7 days</option>
                <option value={30} className="text-slate-900">Last 30 days</option>
                <option value={90} className="text-slate-900">Last 90 days</option>
              </select>
            </div>

            <a
              href={`/api/analytics/export?days=${days}&source=${source}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-medium transition hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>

            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50 active:scale-95"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              Refresh
            </button>

            <ThemeToggle variant="overlay" />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 pt-6">
        {error && (
          <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/70 dark:text-rose-200 dark:ring-rose-800">
            {error}
          </div>
        )}

        {/* FDE Executive Insights Strip (Unit Economics & Actionable Telemetry) */}
        <section className="grid gap-3 rounded-2xl border border-indigo-200/70 bg-gradient-to-r from-indigo-50 via-white to-emerald-50/70 p-4 shadow-sm dark:border-indigo-900/70 dark:from-indigo-950/50 dark:via-slate-900 dark:to-emerald-950/30 sm:grid-cols-2 lg:grid-cols-4">
          {loading && !data ? (
            <>
              <div className="h-12 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-200/70 dark:bg-slate-800" />
            </>
          ) : (
            (() => {
              const avgCostPerQuery =
                data && data.kpis.totalQueries > 0
                  ? data.kpis.totalCostUsd / data.kpis.totalQueries
                  : 0;
              const projected1k = avgCostPerQuery * 1000;
              const topTopic = data?.categories[0]?.category ?? "—";
              const humanPct =
                data?.sentiment.sources.find((s) => s.key === "HUMAN_PROVIDED")?.percentage ?? 0;
              const aiPct =
                data?.sentiment.sources.find((s) => s.key === "AI_EVALUATED")?.percentage ?? 0;
              const cov = data?.sentiment.coverage;
              const humanCovPct = cov?.humanCoveragePercent ?? 0;
              const humanCnt = cov?.humanCount ?? 0;
              const eligCnt = cov?.eligibleQueries ?? data?.kpis.totalQueries ?? 0;
              return (
                <>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                      Avg Cost / Query
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                      {formatUsd(avgCostPerQuery)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                      Projected / 1,000 Queries
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                      ${projected1k.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                      Top Learner Intent
                    </p>
                    <p className="mt-0.5 truncate text-lg font-bold text-slate-900 dark:text-white">
                      {topTopic}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Human Feedback Coverage
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                      {humanCovPct.toFixed(1)}% ({humanCnt}/{eligCnt})
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      Source split: {humanPct}% Human · {aiPct}% AI
                    </p>
                  </div>
                </>
              );
            })()
          )}
        </section>

        {/* Source Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Sentiment &amp; Table Filter:
          </span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: "ALL", label: "All Feedback" },
                { key: "HUMAN_PROVIDED", label: "Human Provided Only" },
                { key: "AI_EVALUATED", label: "AI Evaluated Only" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSource(opt.key)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95",
                  source === opt.key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {data?.sentiment.agreement.ratePercent !== null &&
            data?.sentiment.agreement.ratePercent !== undefined && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800">
                Human vs AI Agreement: {data.sentiment.agreement.ratePercent}% (
                {data.sentiment.agreement.agreed}/{data.sentiment.agreement.compared})
              </span>
            )}
        </div>

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400">
                <MessagesSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Conversations
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data ? data.kpis.totalConversations.toLocaleString() : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-950/80 dark:text-emerald-400">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Queries
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data ? data.kpis.totalQueries.toLocaleString() : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600 dark:bg-violet-950/80 dark:text-violet-400">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Tokens
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data ? formatTokens(data.kpis.totalTokens) : "—"}
                </p>
                {data && (
                  <p className="text-[10px] text-slate-400">
                    {formatTokens(data.kpis.totalInputTokens)} in ·{" "}
                    {formatTokens(data.kpis.totalOutputTokens)} out ·{" "}
                    {formatTokens(data.kpis.totalThinkingTokens)} thk
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600 dark:bg-amber-950/80 dark:text-amber-400">
                <Coins className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Estimated Cost (USD)
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {data ? formatUsd(data.kpis.totalCostUsd) : "—"}
                </p>
                <p
                  className="cursor-help text-[10px] text-slate-400 underline decoration-dotted underline-offset-2"
                  title="Calculated from logged input, cached, output, and thinking tokens using published effective-dated Gemini API rates. This is an estimated public-API cost, separate from actual organiser-gateway charges."
                >
                  Estimated API cost (public pricing)
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Row 2: Question Types · Sentiment Donut · Feedback Source */}
        <section className="grid gap-5 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Question Types</h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Distribution of topics asked by users
            </p>
            {data && data.categories.length > 0 ? (
              <div className="space-y-3">
                {data.categories.map((cat) => (
                  <div key={cat.category}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {cat.category}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {cat.percentage}% ({cat.count})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
                        style={{ width: `${Math.max(4, cat.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-12 text-center text-xs text-slate-400">No queries yet.</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Sentiment Distribution
            </h2>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
              {source === "ALL"
                ? "Effective sentiment (Human overrides AI display)"
                : source === "HUMAN_PROVIDED"
                  ? "Explicit human ratings only"
                  : "AI-inferred context sentiment only"}
            </p>
            {data && data.sentiment.totalResponses > 0 ? (
              <>
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.sentiment.distribution}
                        dataKey="count"
                        nameKey="label"
                        innerRadius={48}
                        outerRadius={74}
                        paddingAngle={3}
                      >
                        {data.sentiment.distribution.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={SENTIMENT_COLORS[entry.key] ?? "#94A3B8"}
                          />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: "12px", color: axisColor }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
                  {data.sentiment.distribution.map((d) => (
                    <div
                      key={d.key}
                      className="rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800/70"
                    >
                      <p className="font-semibold text-slate-700 dark:text-slate-200">{d.label}</p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {d.count} ({d.percentage}%)
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">
                No feedback or evaluated conversations yet.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Feedback Source</h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Share of recorded feedback events (distinct from total query coverage)
            </p>
            <div className="space-y-4">
              {(data?.sentiment.sources ?? []).map((s) => {
                const covPct =
                  s.key === "HUMAN_PROVIDED"
                    ? (data?.sentiment.coverage?.humanCoveragePercent ?? 0)
                    : (data?.sentiment.coverage?.aiCoveragePercent ?? 0);
                const elig = data?.sentiment.coverage?.eligibleQueries ?? data?.kpis.totalQueries ?? 0;
                return (
                  <div key={s.key}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {s.source}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {s.count} · {s.percentage}% of feedback
                      </span>
                    </div>
                    <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          s.key === "HUMAN_PROVIDED" ? "bg-emerald-500" : "bg-indigo-500",
                        )}
                        style={{ width: `${s.count > 0 ? Math.max(5, s.percentage) : 0}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      Query coverage: {covPct.toFixed(1)}% of {elig} eligible queries
                    </p>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
              <strong>Transparency Rule:</strong> AI-evaluated sentiment never overwrites
              human-provided ratings. Both are stored separately for auditability.
            </div>
          </div>
        </section>

        {/* Row 3: Token/Cost Trend + Stage Cost Breakdown */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Token Usage &amp; Cost Trend
            </h2>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Daily total tokens &amp; estimated USD
            </p>
            {data && data.costs.trend.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.costs.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: axisColor }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: axisColor }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: axisColor }}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="tokens"
                      name="Tokens"
                      stroke="#6366F1"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="costUsd"
                      name="Cost (USD)"
                      stroke="#10B981"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">No usage telemetry yet.</p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Stage-Wise Cost Breakdown
            </h2>
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              Cost split across routing, RAG, resume parse, job re-rank &amp; sentiment eval
            </p>
            {data && data.costs.byStage.length > 0 ? (
              <>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.costs.byStage} layout="vertical" margin={{ left: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: axisColor }} />
                      <YAxis
                        type="category"
                        dataKey="stage"
                        width={130}
                        tick={{ fontSize: 10, fill: axisColor }}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="costUsd" name="Cost (USD)" fill="#7C3AED" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
                  Stage sum:{" "}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {formatUsd(
                      data.costs.stageTotalUsd ??
                        data.costs.byStage.reduce((s, x) => s + x.costUsd, 0),
                    )}
                  </strong>{" "}
                  vs Total KPI:{" "}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {formatUsd(data.kpis.totalCostUsd)}
                  </strong>{" "}
                  (estimated public pricing; separate from actual gateway billing)
                </p>
              </>
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">No stage data yet.</p>
            )}
          </div>
        </section>

        {/* Row 4: Recent Conversations Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Conversations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click any row to inspect full turn-by-turn transcript &amp; stage costs
              </p>
            </div>
            <span className="shrink-0 text-[10px] font-medium text-slate-400 md:hidden">
              Swipe table →
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-5 py-3">#</th>
                  <th className="px-4 py-3">User Question (Sample)</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Feedback</th>
                  <th className="px-4 py-3">Sentiment Source</th>
                  <th className="px-4 py-3">Tokens (In / Out)</th>
                  <th className="px-5 py-3 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data && data.recentConversations.length > 0 ? (
                  data.recentConversations.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => void openDrilldown(row.id)}
                      className="cursor-pointer transition hover:bg-indigo-50/40 dark:hover:bg-slate-800/70"
                    >
                      <td className="px-5 py-3 font-medium text-slate-400">{idx + 1}</td>
                      <td className="max-w-xs truncate px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {row.sampleQuestion}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {row.category}
                      </td>
                      <td className="px-4 py-3">
                        <SentimentChip sentiment={row.sentiment} />
                      </td>
                      <td className="px-4 py-3">
                        <SourceBadge source={row.sentimentSource} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {row.inputTokens.toLocaleString()} /{" "}
                        {(row.outputTokens + row.thinkingTokens).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-indigo-700 dark:text-indigo-300">
                        {formatUsd(row.costUsd)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                      <p>No conversations found for this filter yet.</p>
                      <Link
                        href="/chat"
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                      >
                        Start a Chat
                      </Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Conversation Drill-Down Drawer */}
      {drilldown && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in justify-end bg-slate-900/50 backdrop-blur-[1px]"
          onClick={() => setDrilldown(null)}
        >
          <div
            className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {drilldown.conversation.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Total Cost: {formatUsd(drilldown.conversation.totalCostUsd)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrilldown(null)}
                aria-label="Close drawer"
              >
                <X className="h-5 w-5 text-slate-500 dark:text-slate-300" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Feedback &amp; Sentiment Records
                </h4>
                {drilldown.feedbackEvents.length === 0 ? (
                  <p className="text-slate-400">No feedback recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {drilldown.feedbackEvents.map((fb, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-200 p-3 dark:border-slate-700 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center gap-2">
                          <SentimentChip sentiment={fb.sentiment} />
                          <SourceBadge source={fb.source} />
                          {fb.confidence && (
                            <span className="text-[10px] text-slate-400">
                              conf {Math.round(Number(fb.confidence) * 100)}%
                            </span>
                          )}
                        </div>
                        {fb.rationale && (
                          <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                            {fb.rationale}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Stage-Wise Token &amp; Cost Logs
                </h4>
                <div className="space-y-1.5">
                  {drilldown.usageEvents.map((u, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
                    >
                      <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200">
                        {u.stage} · {u.modelId}
                      </span>
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {u.inputTokens}/{u.outputTokens}
                        {u.thinkingTokens > 0 ? `+${u.thinkingTokens}t` : ""} ·{" "}
                        {formatUsd(u.estimatedCostUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Transcript
                </h4>
                <div className="space-y-2">
                  {drilldown.messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-xl px-3.5 py-2.5",
                        m.role === "user"
                          ? "bg-emerald-50 text-slate-900 dark:bg-emerald-950/60 dark:text-slate-100"
                          : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
                      )}
                    >
                      <p className="mb-0.5 text-[10px] font-semibold uppercase text-slate-400">
                        {m.role}
                      </p>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
