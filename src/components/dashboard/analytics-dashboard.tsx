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
  Layers,
  Meh,
  MessageSquare,
  MessagesSquare,
  RefreshCw,
  Smile,
  X,
} from "lucide-react";
import { cn, formatTokens, formatUsd } from "@/lib/utils";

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
    sources: { source: string; key: string; count: number; percentage: number }[];
    agreement: { compared: number; agreed: number; ratePercent: number | null };
  };
  costs: {
    trend: { day: string; tokens: number; costUsd: number }[];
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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <Smile className="h-3.5 w-3.5" /> Happy
      </span>
    );
  }
  if (sentiment === "NOT_HAPPY") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
        <Frown className="h-3.5 w-3.5" /> Not happy
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
      <Meh className="h-3.5 w-3.5" /> Neutral
    </span>
  );
}

function SourceBadge({ source }: { source: string | null }) {
  if (!source) return <span className="text-xs text-slate-400">—</span>;
  if (source === "HUMAN_PROVIDED") {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
        Human Provided
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
      AI Evaluated
    </span>
  );
}

export function AnalyticsDashboard() {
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

  async function openDrilldown(convoId: string) {
    const res = await fetch(`/api/conversations/${convoId}`);
    if (!res.ok) return;
    const json = await res.json();
    setDrilldown(json as DrilldownDetail);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header Banner */}
      <header className="bg-gradient-to-r from-indigo-700 via-indigo-600 to-violet-600 text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-indigo-100">
              <Link href="/chat" className="inline-flex items-center gap-1 hover:text-white">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to Chat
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
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs">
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
              href={`/api/analytics/export?days=${days}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>

            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 pt-6">
        {error && (
          <div className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">
            {error}
          </div>
        )}

        {/* Source Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <span className="text-xs font-semibold text-slate-600">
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
                  "rounded-full px-3 py-1 text-xs font-semibold transition",
                  source === opt.key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {data?.sentiment.agreement.ratePercent !== null &&
            data?.sentiment.agreement.ratePercent !== undefined && (
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Human vs AI Agreement: {data.sentiment.agreement.ratePercent}% (
                {data.sentiment.agreement.agreed}/{data.sentiment.agreement.compared})
              </span>
            )}
        </div>

        {/* KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
                <MessagesSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Total Conversations</p>
                <p className="text-2xl font-bold text-slate-900">
                  {data ? data.kpis.totalConversations.toLocaleString() : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Total Queries</p>
                <p className="text-2xl font-bold text-slate-900">
                  {data ? data.kpis.totalQueries.toLocaleString() : "—"}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-violet-50 p-2.5 text-violet-600">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Total Tokens</p>
                <p className="text-2xl font-bold text-slate-900">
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

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
                <Coins className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Estimated Cost (USD)</p>
                <p className="text-2xl font-bold text-slate-900">
                  {data ? formatUsd(data.kpis.totalCostUsd) : "—"}
                </p>
                <p className="text-[10px] text-slate-400">
                  Effective-dated paid-tier equivalent
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Row 2: Question Types · Sentiment Donut · Feedback Source */}
        <section className="grid gap-5 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Question Types</h2>
            <p className="mb-4 text-xs text-slate-500">Distribution of topics asked by users</p>
            {data && data.categories.length > 0 ? (
              <div className="space-y-3">
                {data.categories.map((cat) => (
                  <div key={cat.category}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{cat.category}</span>
                      <span className="font-semibold text-slate-900">
                        {cat.percentage}% ({cat.count})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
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

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Sentiment Distribution</h2>
            <p className="mb-2 text-xs text-slate-500">
              {source === "ALL"
                ? "Effective sentiment (Human overrides AI display)"
                : source === "HUMAN_PROVIDED"
                  ? "Explicit human ratings only"
                  : "AI-inferred context sentiment only"}
            </p>
            {data && data.sentiment.totalResponses > 0 ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.sentiment.distribution}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {data.sentiment.distribution.map((entry) => (
                        <Cell
                          key={entry.key}
                          fill={SENTIMENT_COLORS[entry.key] ?? "#94A3B8"}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">
                No feedback or evaluated conversations yet.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Feedback Source</h2>
            <p className="mb-4 text-xs text-slate-500">
              Clearly differentiates explicit user clicks vs AI evaluation
            </p>
            <div className="space-y-4">
              {(data?.sentiment.sources ?? []).map((s) => (
                <div key={s.key}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">{s.source}</span>
                    <span className="font-bold text-slate-900">
                      {s.percentage}% ({s.count})
                    </span>
                  </div>
                  <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        "h-full rounded-full",
                        s.key === "HUMAN_PROVIDED" ? "bg-emerald-500" : "bg-indigo-500",
                      )}
                      style={{ width: `${s.count > 0 ? Math.max(5, s.percentage) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600">
              <strong>Transparency Rule:</strong> AI-evaluated sentiment never overwrites
              human-provided ratings. Both are stored separately for auditability.
            </div>
          </div>
        </section>

        {/* Row 3: Token/Cost Trend + Stage Cost Breakdown */}
        <section className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Token Usage &amp; Cost Trend</h2>
            <p className="mb-3 text-xs text-slate-500">Daily total tokens &amp; estimated USD</p>
            {data && data.costs.trend.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.costs.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11 }} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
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

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Stage-Wise Cost Breakdown</h2>
            <p className="mb-3 text-xs text-slate-500">
              Cost split across routing, RAG, resume parse, job re-rank &amp; sentiment eval
            </p>
            {data && data.costs.byStage.length > 0 ? (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.costs.byStage} layout="vertical" margin={{ left: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis type="number" tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="stage" width={130} tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="costUsd" name="Cost (USD)" fill="#7C3AED" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-slate-400">No stage data yet.</p>
            )}
          </div>
        </section>

        {/* Row 4: Recent Conversations Table */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Recent Conversations</h2>
              <p className="text-xs text-slate-500">
                Click any row to inspect full turn-by-turn transcript &amp; stage costs
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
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
              <tbody className="divide-y divide-slate-100">
                {data && data.recentConversations.length > 0 ? (
                  data.recentConversations.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => void openDrilldown(row.id)}
                      className="cursor-pointer transition hover:bg-indigo-50/40"
                    >
                      <td className="px-5 py-3 font-medium text-slate-400">{idx + 1}</td>
                      <td className="max-w-xs truncate px-4 py-3 font-medium text-slate-900">
                        {row.sampleQuestion}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{row.category}</td>
                      <td className="px-4 py-3">
                        <SentimentChip sentiment={row.sentiment} />
                      </td>
                      <td className="px-4 py-3">
                        <SourceBadge source={row.sentimentSource} />
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {row.inputTokens.toLocaleString()} /{" "}
                        {(row.outputTokens + row.thinkingTokens).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold text-indigo-700">
                        {formatUsd(row.costUsd)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                      No conversations found for this filter yet.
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
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {drilldown.conversation.title}
                </h3>
                <p className="text-xs text-slate-500">
                  Total Cost: {formatUsd(drilldown.conversation.totalCostUsd)}
                </p>
              </div>
              <button type="button" onClick={() => setDrilldown(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500">
                  Feedback &amp; Sentiment Records
                </h4>
                {drilldown.feedbackEvents.length === 0 ? (
                  <p className="text-slate-400">No feedback recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {drilldown.feedbackEvents.map((fb, i) => (
                      <div key={i} className="rounded-lg border border-slate-200 p-3">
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
                          <p className="mt-1.5 text-slate-600">{fb.rationale}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500">
                  Stage-Wise Token &amp; Cost Logs
                </h4>
                <div className="space-y-1.5">
                  {drilldown.usageEvents.map((u, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                    >
                      <span className="font-mono text-[11px] text-slate-700">
                        {u.stage} · {u.modelId}
                      </span>
                      <span className="font-semibold text-indigo-700">
                        {u.inputTokens}/{u.outputTokens}
                        {u.thinkingTokens > 0 ? `+${u.thinkingTokens}t` : ""} ·{" "}
                        {formatUsd(u.estimatedCostUsd)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 font-semibold uppercase tracking-wide text-slate-500">
                  Transcript
                </h4>
                <div className="space-y-2">
                  {drilldown.messages.map((m) => (
                    <div
                      key={m.id}
                      className={cn(
                        "rounded-xl px-3.5 py-2.5",
                        m.role === "user"
                          ? "bg-emerald-50 text-slate-900"
                          : "border border-slate-200 bg-white text-slate-800",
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
