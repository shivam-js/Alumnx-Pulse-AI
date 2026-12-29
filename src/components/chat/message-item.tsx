"use client";

import { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Coins,
  Copy,
  FileText,
  Frown,
  Loader2,
  Meh,
  Smile,
  Sparkles,
} from "lucide-react";
import { cn, formatBytes, formatTokens, formatUsd } from "@/lib/utils";
import { JobCard } from "./job-card";
import type { UiFeedback, UiMessage, UiUsageEvent } from "./chat-types";

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function getContextualSuggestions(msg: UiMessage): string[] {
  if (msg.jobCards && msg.jobCards.length > 0) {
    return [
      "Which key skills should I highlight for these roles?",
      "What does the AI FDE Accelerator cover?",
      "Filter to remote or hybrid opportunities",
    ];
  }
  if (msg.abstained) {
    return [
      "What programs does Alumnx AI Labs offer?",
      "Find AI Engineer jobs on Alumnx",
      "How can I contact Alumnx support?",
    ];
  }
  return [
    "When does the next cohort start?",
    "Compare Standard vs Placement Support",
    "Share a few alumni success stories",
  ];
}

interface MessageItemProps {
  msg: UiMessage;
  isLatestAssistant: boolean;
  showDatePill: boolean;
  dateLabel: string;
  usage: UiUsageEvent[];
  feedback?: UiFeedback;
  isExpanded: boolean;
  onToggleExpand: (msgId: string) => void;
  onFeedback: (msgId: string, sentiment: "HAPPY" | "NEUTRAL" | "NOT_HAPPY") => void;
  onQuickPrompt: (prompt: string) => void;
}

export const MessageItem = memo(function MessageItem({
  msg,
  isLatestAssistant,
  showDatePill,
  dateLabel,
  usage,
  feedback,
  isExpanded,
  onToggleExpand,
  onFeedback,
  onQuickPrompt,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [jobFilter, setJobFilter] = useState<"all" | "remote" | "strong">("all");
  const isUser = msg.role === "user";

  const msgCost = usage.reduce((s, u) => s + Number(u.estimatedCostUsd), 0);
  const msgTok = usage.reduce((s, u) => s + u.totalTokens, 0);

  const uniqueCitations = msg.citations
    ? Array.from(new Map(msg.citations.map((cit) => [cit.sectionPath, cit])).values()).slice(0, 3)
    : [];

  const filteredJobs = useMemo(() => {
    const cards = msg.jobCards ?? [];
    if (jobFilter === "remote") {
      return cards.filter((j) =>
        /remote|hybrid|anywhere/i.test(`${j.location} ${j.workMode ?? ""}`),
      );
    }
    if (jobFilter === "strong") {
      return cards.filter((j) => j.matchScore >= 70);
    }
    return cards;
  }, [msg.jobCards, jobFilter]);

  const remoteCount = useMemo(
    () =>
      (msg.jobCards ?? []).filter((j) =>
        /remote|hybrid|anywhere/i.test(`${j.location} ${j.workMode ?? ""}`),
      ).length,
    [msg.jobCards],
  );
  const strongCount = useMemo(
    () => (msg.jobCards ?? []).filter((j) => j.matchScore >= 70).length,
    [msg.jobCards],
  );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  }

  const suggestions = !isUser && isLatestAssistant ? getContextualSuggestions(msg) : [];

  return (
    <div className="animate-fade-slide-up">
      {showDatePill && (
        <div className="my-2.5 flex justify-center">
          <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-sm dark:bg-whatsapp-nightPanel/95 dark:text-slate-300">
            {dateLabel}
          </span>
        </div>
      )}

      <div className={cn("flex min-w-0", isUser ? "justify-end" : "justify-start")}>
        <div
          className={cn(
            "group relative min-w-0 max-w-[94%] overflow-hidden rounded-2xl px-3.5 py-2.5 shadow-sm transition-colors duration-150 sm:max-w-[78%] sm:px-4",
            isUser
              ? "rounded-tr-sm bg-whatsapp-userBubble text-slate-900 dark:bg-whatsapp-nightUserBubble dark:text-slate-50"
              : "rounded-tl-sm bg-whatsapp-aiBubble text-slate-900 dark:bg-whatsapp-nightAiBubble dark:text-slate-100",
          )}
        >
          {!isUser && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              title="Copy response"
              aria-label="Copy response"
              className="absolute right-2 top-2 rounded-lg p-1 text-slate-400 opacity-0 transition hover:bg-slate-100 hover:text-slate-700 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-100"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {msg.attachmentMeta ? (
            <div className="flex min-w-0 max-w-full items-center gap-2.5 overflow-hidden rounded-xl bg-white/80 p-2.5 ring-1 ring-emerald-200 dark:bg-whatsapp-nightSidebar/80 dark:ring-emerald-700/60">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500 text-xs font-bold text-white">
                {msg.attachmentMeta.filename.toLowerCase().endsWith(".pdf") ? "PDF" : "DOC"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {msg.attachmentMeta.filename}
                </p>
                <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {msg.attachmentMeta.status === "uploading" ? (
                    <>
                      <Loader2 className="h-3 w-3 animate-spin text-emerald-500" />
                      {formatBytes(msg.attachmentMeta.sizeBytes)} · Uploading...
                    </>
                  ) : (
                    <>
                      {formatBytes(msg.attachmentMeta.sizeBytes)} · Parsed securely
                    </>
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div
              className={cn(
                "prose prose-sm max-w-none break-words text-[13.5px] leading-relaxed [overflow-wrap:anywhere] prose-p:my-1 prose-ul:my-1 prose-li:my-0.5 dark:prose-invert sm:text-sm",
                !isUser && "pr-6",
              )}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
            </div>
          )}

          {/* Interactive Job Cards + Clean Filter Bar */}
          {msg.jobCards && msg.jobCards.length > 0 && (
            <div className="mt-3 space-y-2.5">
              {msg.jobCards.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "all", label: `All (${msg.jobCards.length})` },
                      ...(remoteCount > 0
                        ? [{ id: "remote", label: `Remote / Hybrid (${remoteCount})` }]
                        : []),
                      ...(strongCount > 0
                        ? [{ id: "strong", label: `70%+ Match (${strongCount})` }]
                        : []),
                    ] as { id: "all" | "remote" | "strong"; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setJobFilter(opt.id)}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition",
                        jobFilter === opt.id
                          ? "bg-whatsapp-header text-white dark:bg-emerald-600"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-whatsapp-nightSidebar dark:text-slate-300 dark:hover:bg-slate-700",
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {filteredJobs.length > 0 ? (
                filteredJobs.map((job) => (
                  <JobCard key={`${msg.id}-${job.jobUrl}`} job={job} />
                ))
              ) : (
                <p className="py-3 text-center text-xs text-slate-400">
                  No roles match this filter. Tap All to view all recommendations.
                </p>
              )}
            </div>
          )}

          {!isUser && !msg.abstained && uniqueCitations.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2 dark:border-whatsapp-nightBorder">
              {uniqueCitations.map((cit) => (
                <span
                  key={`${msg.id}-cit-${cit.sectionPath}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-whatsapp-nightSidebar dark:text-slate-300"
                >
                  <FileText className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{cit.sectionPath}</span>
                </span>
              ))}
            </div>
          )}

          <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
            <span>{formatTime(msg.createdAt)}</span>
            {isUser && <CheckCheck className="h-3.5 w-3.5 text-whatsapp-tick" />}
          </div>

          {!isUser && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-whatsapp-nightBorder">
              <div className="flex flex-wrap items-center gap-1">
                {(
                  [
                    { key: "HAPPY", label: "Happy", Icon: Smile },
                    { key: "NEUTRAL", label: "Neutral", Icon: Meh },
                    { key: "NOT_HAPPY", label: "Not happy", Icon: Frown },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = feedback?.sentiment === key;
                  const isHuman = feedback?.source === "HUMAN_PROVIDED";
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onFeedback(msg.id, key)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition active:scale-95",
                        active && isHuman
                          ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300 dark:bg-emerald-900/70 dark:text-emerald-200 dark:ring-emerald-700"
                          : active
                            ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:ring-indigo-700"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-whatsapp-nightSidebar dark:text-slate-300 dark:hover:bg-slate-700",
                      )}
                    >
                      <Icon className="h-3 w-3" />
                      {label}
                    </button>
                  );
                })}
                {feedback && (
                  <span className="ml-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    {feedback.source === "HUMAN_PROVIDED" ? "Human" : "AI Eval"}
                  </span>
                )}
              </div>

              {usage.length > 0 && (
                <button
                  type="button"
                  onClick={() => onToggleExpand(msg.id)}
                  title="View token & cost breakdown for this reply"
                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-whatsapp-nightSidebar dark:hover:text-slate-200"
                >
                  <Coins className="h-2.5 w-2.5" />
                  {formatTokens(msgTok)} · {formatUsd(msgCost)}
                  {isExpanded ? (
                    <ChevronUp className="h-2.5 w-2.5" />
                  ) : (
                    <ChevronDown className="h-2.5 w-2.5" />
                  )}
                </button>
              )}
            </div>
          )}

          {!isUser && isExpanded && usage.length > 0 && (
            <div className="mt-2 animate-fade-in rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200 dark:bg-whatsapp-nightSidebar dark:text-slate-200 dark:ring-whatsapp-nightBorder">
              <p className="mb-1 font-semibold text-slate-900 dark:text-white">
                Stage-Wise Token &amp; Cost Breakdown
              </p>
              <div className="space-y-1">
                {usage.map((u, i) => (
                  <div
                    key={`${msg.id}-u-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 text-[10px]"
                  >
                    <span className="font-mono text-slate-600 dark:text-slate-400">
                      {u.stage} ({u.modelId})
                    </span>
                    <span className="font-medium">
                      {u.inputTokens} in / {u.outputTokens} out
                      {u.thinkingTokens > 0 ? ` / ${u.thinkingTokens} thk` : ""} ·{" "}
                      {formatUsd(u.estimatedCostUsd)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Contextual Smart Follow-Up Chips (only on latest assistant turn!) */}
      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-1">
          {suggestions.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onQuickPrompt(chip)}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-emerald-800 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:bg-emerald-50 active:scale-95 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel dark:text-emerald-300 dark:hover:border-emerald-600 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>{chip}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
});
