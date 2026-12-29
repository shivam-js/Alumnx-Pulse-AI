"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  BarChart3,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Coins,
  FileText,
  Frown,
  LogOut,
  Meh,
  MessageSquarePlus,
  Paperclip,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  X,
} from "lucide-react";
import { cn, formatBytes, formatTokens, formatUsd } from "@/lib/utils";
import { JobCard } from "./job-card";
import type {
  UiActiveResume,
  UiConversation,
  UiFeedback,
  UiMessage,
  UiUsageEvent,
} from "./chat-types";

const STARTER_PROMPTS = [
  "What programs does Alumnx AI Labs offer and what are the fees?",
  "Who founded Alumnx AI Labs and what is his background?",
  "Find AI Engineer jobs on the Alumnx portal",
  "Share a few alumni success stories",
];

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

function formatDatePill(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString([], {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

export function ChatWorkspace({ user }: { user: { userId: string; name: string; email: string } }) {
  const router = useRouter();
  const [conversations, setConversations] = useState<UiConversation[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeConvo, setActiveConvo] = useState<UiConversation | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [usageEvents, setUsageEvents] = useState<UiUsageEvent[]>([]);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, UiFeedback>>({});
  const [activeResume, setActiveResume] = useState<UiActiveResume | null>(null);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [expandedTokenId, setExpandedTokenId] = useState<string | null>(null);
  const [showCostDrawer, setShowCostDrawer] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/conversations");
    if (!res.ok) return [];
    const data = await res.json();
    const list = (data.conversations ?? []) as UiConversation[];
    setConversations(list);
    return list;
  }, []);

  const loadConversationDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/conversations/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    setActiveConvo(data.conversation);
    setMessages(data.messages ?? []);
    setUsageEvents(data.usageEvents ?? []);
    setActiveResume(data.activeResume ?? null);

    const fb: Record<string, UiFeedback> = {};
    for (const ev of (data.feedbackEvents ?? []) as UiFeedback[]) {
      if (!ev.messageId) continue;
      // Prioritize HUMAN_PROVIDED display over AI_EVALUATED
      if (!fb[ev.messageId] || ev.source === "HUMAN_PROVIDED") {
        fb[ev.messageId] = ev;
      }
    }
    setFeedbackMap(fb);
  }, []);

  useEffect(() => {
    void (async () => {
      const list = await loadConversations();
      if (list[0]) {
        setActiveId(list[0].id);
        await loadConversationDetail(list[0].id);
      }
    })();
  }, [loadConversations, loadConversationDetail]);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, statusText, scrollToBottom]);

  async function ensureConversation(): Promise<string> {
    if (activeId) return activeId;
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New Chat" }),
    });
    const data = await res.json();
    const created = data.conversation as UiConversation;
    setActiveId(created.id);
    setActiveConvo(created);
    setConversations((prev) => [created, ...prev]);
    return created.id;
  }

  async function handleNewChat() {
    setErrorBanner("");
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "New Chat" }),
    });
    if (!res.ok) return;
    const data = await res.json();
    const created = data.conversation as UiConversation;
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setActiveConvo(created);
    setMessages([]);
    setUsageEvents([]);
    setFeedbackMap({});
    setActiveResume(null);
  }

  async function handleDeleteChat(id: string) {
    const res = await fetch(`/api/conversations/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);
    if (activeId === id) {
      if (next[0]) {
        setActiveId(next[0].id);
        await loadConversationDetail(next[0].id);
      } else {
        setActiveId(null);
        setActiveConvo(null);
        setMessages([]);
        setUsageEvents([]);
        setActiveResume(null);
      }
    }
  }

  async function handleSendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    setErrorBanner("");
    setInput("");
    setSending(true);
    setStatusText("Sending...");

    try {
      const convoId = await ensureConversation();
      const optimisticId = `temp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: optimisticId, role: "user", content: text, createdAt: new Date().toISOString() },
      ]);

      const res = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convoId, message: text }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        setErrorBanner(errData.error ?? "Failed to get response.");
        setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const chunk of parts) {
          const eventMatch = /^event:\s*(.+)$/m.exec(chunk);
          const dataMatch = /^data:\s*(.+)$/m.exec(chunk);
          const ev = eventMatch?.[1]?.trim();
          const rawData = dataMatch?.[1];
          if (!ev || !rawData) continue;
          const payload = JSON.parse(rawData);

          if (ev === "status") {
            setStatusText(payload.text ?? "Thinking...");
          } else if (ev === "error") {
            setErrorBanner(payload.error ?? "Error generating reply.");
          } else if (ev === "message") {
            await loadConversationDetail(convoId);
            await loadConversations();
            // Refresh once after async AI_EVALUATED sentiment completes via Next.js after()
            setTimeout(() => {
              void loadConversationDetail(convoId);
            }, 3500);
          }
        }
      }
    } catch {
      setErrorBanner("Connection interrupted. Please try again.");
    } finally {
      setSending(false);
      setStatusText("");
    }
  }

  async function handleResumeFile(file: File) {
    setErrorBanner("");
    setUploading(true);
    setStatusText("Validating & parsing resume, matching Alumnx Jobs...");
    try {
      const convoId = await ensureConversation();
      const form = new FormData();
      form.append("file", file);
      form.append("conversationId", convoId);

      const res = await fetch("/api/resumes/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error ?? "Resume upload failed.");
        return;
      }
      await loadConversationDetail(convoId);
      await loadConversations();
    } catch {
      setErrorBanner("Resume upload failed due to a network error.");
    } finally {
      setUploading(false);
      setStatusText("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleFeedback(messageId: string, sentiment: "HAPPY" | "NEUTRAL" | "NOT_HAPPY") {
    if (!activeId) return;
    setFeedbackMap((prev) => ({
      ...prev,
      [messageId]: { messageId, source: "HUMAN_PROVIDED", sentiment },
    }));
    await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId: activeId, messageId, sentiment }),
    });
  }

  async function handleDeleteResume() {
    if (!activeResume) return;
    const res = await fetch(`/api/resumes/${activeResume.id}`, { method: "DELETE" });
    if (res.ok) {
      setActiveResume(null);
      if (activeId) await loadConversationDetail(activeId);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const filteredConvos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const usageByMessage = useMemo(() => {
    const map = new Map<string, UiUsageEvent[]>();
    for (const ev of usageEvents) {
      if (!ev.messageId) continue;
      const arr = map.get(ev.messageId) ?? [];
      arr.push(ev);
      map.set(ev.messageId, arr);
    }
    return map;
  }, [usageEvents]);

  const stageSummary = useMemo(() => {
    const map = new Map<string, { tokens: number; cost: number; calls: number }>();
    for (const ev of usageEvents) {
      const cur = map.get(ev.stage) ?? { tokens: 0, cost: 0, calls: 0 };
      cur.tokens += ev.totalTokens;
      cur.cost += Number(ev.estimatedCostUsd);
      cur.calls += 1;
      map.set(ev.stage, cur);
    }
    return Array.from(map.entries()).map(([stage, stats]) => ({ stage, ...stats }));
  }, [usageEvents]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100">
      {/* Left Sidebar — Persistent Chat History */}
      <aside className="hidden w-80 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-16 items-center justify-between bg-whatsapp-header px-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-bold text-whatsapp-header">
              A
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold">Alumnx Pulse</p>
              <p className="text-[11px] text-emerald-100">{user.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleNewChat}
              title="New chat"
              className="rounded-lg p-2 hover:bg-white/15"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="rounded-lg p-2 hover:bg-white/15"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-slate-100 p-3">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats..."
              className="w-full rounded-lg bg-slate-100 py-2 pl-9 pr-3 text-xs outline-none focus:ring-2 focus:ring-emerald-200"
            />
          </div>
          <Link
            href="/dashboard"
            className="mt-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Analytics Dashboard
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredConvos.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-slate-400">
              No conversations yet. Start chatting!
            </p>
          ) : (
            filteredConvos.map((convo) => {
              const selected = convo.id === activeId;
              return (
                <div
                  key={convo.id}
                  onClick={() => {
                    setActiveId(convo.id);
                    void loadConversationDetail(convo.id);
                  }}
                  className={cn(
                    "group flex cursor-pointer items-start justify-between gap-2 border-b border-slate-100 px-4 py-3 transition hover:bg-slate-50",
                    selected && "bg-emerald-50/70 hover:bg-emerald-50/70",
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{convo.title}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>{formatUsd(convo.totalCostUsd)}</span>
                      <span>·</span>
                      <span>
                        {formatTokens(
                          convo.totalInputTokens +
                            convo.totalOutputTokens +
                            convo.totalThinkingTokens,
                        )}{" "}
                        tok
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDeleteChat(convo.id);
                    }}
                    title="Delete chat"
                    className="hidden rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 group-hover:block"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main WhatsApp Chat Column */}
      <div
        className={cn("relative flex flex-1 flex-col bg-whatsapp-bg", dragOver && "ring-4 ring-inset ring-emerald-400")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const dropped = e.dataTransfer.files?.[0];
          if (dropped) void handleResumeFile(dropped);
        }}
      >
        {/* WhatsApp Top Bar */}
        <header className="flex h-16 shrink-0 items-center justify-between bg-whatsapp-header px-4 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white font-bold text-whatsapp-header">
              A
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-semibold sm:text-base">
                Alumnx AI Labs Assistant
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] text-emerald-100">
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                online · grounded KB + read-only MCP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {activeResume && (
              <button
                type="button"
                onClick={handleDeleteResume}
                title="Purge uploaded resume data"
                className="hidden items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-medium hover:bg-rose-500/80 sm:inline-flex"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Resume
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCostDrawer((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/25"
            >
              <Coins className="h-3.5 w-3.5" />
              {activeConvo ? formatUsd(activeConvo.totalCostUsd) : "$0.0000"}
            </button>
            <Link
              href="/dashboard"
              className="inline-flex items-center rounded-lg bg-white/15 p-2 hover:bg-white/25 md:hidden"
              title="Dashboard"
            >
              <BarChart3 className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {/* Messages Area */}
        <main className="flex-1 overflow-y-auto px-3 py-4 sm:px-6">
          {messages.length === 0 ? (
            <div className="mx-auto mt-10 max-w-xl text-center">
              <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-emerald-700 shadow-sm">
                <ShieldCheck className="h-3.5 w-3.5" />
                Strictly grounded in official Alumnx KB
              </div>
              <h2 className="text-xl font-bold text-slate-800">
                Ask anything about Alumnx AI Labs or match your resume
              </h2>
              <p className="mt-1.5 text-sm text-slate-600">
                Drag &amp; drop or click the paperclip below to upload your PDF/DOCX resume
                for smart, ranked job recommendations.
              </p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSendMessage(prompt)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-medium text-slate-700 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-3">
              {messages.map((msg, idx) => {
                const prevDate = idx > 0 ? formatDatePill(messages[idx - 1]!.createdAt) : "";
                const curDate = formatDatePill(msg.createdAt);
                const showDate = curDate !== prevDate;
                const isUser = msg.role === "user";
                const msgUsage = usageByMessage.get(msg.id) ?? [];
                const msgCost = msgUsage.reduce((s, u) => s + Number(u.estimatedCostUsd), 0);
                const msgTok = msgUsage.reduce((s, u) => s + u.totalTokens, 0);
                const fb = feedbackMap[msg.id];
                const isExpanded = expandedTokenId === msg.id;

                return (
                  <div key={msg.id}>
                    {showDate && (
                      <div className="my-2 flex justify-center">
                        <span className="rounded-lg bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
                          {curDate}
                        </span>
                      </div>
                    )}

                    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
                      <div
                        className={cn(
                          "max-w-[88%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[78%]",
                          isUser
                            ? "rounded-tr-sm bg-whatsapp-userBubble text-slate-900"
                            : "rounded-tl-sm bg-whatsapp-aiBubble text-slate-900",
                        )}
                      >
                        {msg.attachmentMeta ? (
                          <div className="flex items-center gap-3 rounded-xl bg-white/80 p-2.5 ring-1 ring-emerald-200">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-rose-500 text-xs font-bold text-white">
                              {msg.attachmentMeta.filename.toLowerCase().endsWith(".pdf")
                                ? "PDF"
                                : "DOC"}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {msg.attachmentMeta.filename}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatBytes(msg.attachmentMeta.sizeBytes)} · Parsed securely
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="prose prose-sm max-w-none text-sm leading-relaxed prose-p:my-1 prose-ul:my-1 prose-li:my-0.5">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {msg.content}
                            </ReactMarkdown>
                          </div>
                        )}

                        {msg.jobCards && msg.jobCards.length > 0 && (
                          <div className="mt-3 space-y-2.5">
                            {msg.jobCards.map((job) => (
                              <JobCard key={`${msg.id}-${job.jobUrl}`} job={job} />
                            ))}
                          </div>
                        )}

                        {!isUser && msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2">
                            {Array.from(
                              new Map(
                                msg.citations.map((cit) => [cit.sectionPath, cit]),
                              ).values(),
                            )
                              .slice(0, 3)
                              .map((cit) => (
                                <span
                                  key={`${msg.id}-cit-${cit.sectionPath}`}
                                  className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                                >
                                  <FileText className="h-2.5 w-2.5" />
                                  {cit.sectionPath}
                                </span>
                              ))}
                          </div>
                        )}

                        <div className="mt-1.5 flex items-center justify-end gap-1.5 text-[10px] text-slate-500">
                          <span>{formatTime(msg.createdAt)}</span>
                          {isUser && <CheckCheck className="h-3.5 w-3.5 text-whatsapp-tick" />}
                        </div>

                        {!isUser && (
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                            {/* Explicit Feedback Buttons (HUMAN_PROVIDED) */}
                            <div className="flex items-center gap-1">
                              {(
                                [
                                  { key: "HAPPY", label: "Happy", Icon: Smile },
                                  { key: "NEUTRAL", label: "Neutral", Icon: Meh },
                                  { key: "NOT_HAPPY", label: "Not happy", Icon: Frown },
                                ] as const
                              ).map(({ key, label, Icon }) => {
                                const active = fb?.sentiment === key;
                                const isHuman = fb?.source === "HUMAN_PROVIDED";
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() => void handleFeedback(msg.id, key)}
                                    className={cn(
                                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition",
                                      active && isHuman
                                        ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
                                        : active
                                          ? "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200"
                                          : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                                    )}
                                  >
                                    <Icon className="h-3 w-3" />
                                    {label}
                                  </button>
                                );
                              })}
                              {fb && (
                                <span className="ml-1 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                                  {fb.source === "HUMAN_PROVIDED" ? "Human" : "AI Eval"}
                                </span>
                              )}
                            </div>

                            {/* Per-Query Token & Cost Pill */}
                            {msgUsage.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedTokenId(isExpanded ? null : msg.id)}
                                className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                <Coins className="h-3 w-3" />
                                {formatTokens(msgTok)} · {formatUsd(msgCost)}
                                {isExpanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            )}
                          </div>
                        )}

                        {!isUser && isExpanded && msgUsage.length > 0 && (
                          <div className="mt-2 rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-700 ring-1 ring-slate-200">
                            <p className="mb-1 font-semibold text-slate-900">
                              Stage-Wise Token &amp; Cost Breakdown
                            </p>
                            <div className="space-y-1">
                              {msgUsage.map((u, i) => (
                                <div
                                  key={`${msg.id}-u-${i}`}
                                  className="flex items-center justify-between gap-2 text-[10px]"
                                >
                                  <span className="font-mono text-slate-600">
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
                  </div>
                );
              })}

              {(sending || uploading) && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-tl-sm bg-white px-4 py-2.5 text-xs font-medium text-slate-600 shadow-sm">
                    <span className="inline-flex items-center gap-2">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      {statusText || "Working..."}
                    </span>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          )}
        </main>

        {errorBanner && (
          <div className="mx-auto mb-2 flex w-[calc(100%-2rem)] max-w-3xl items-center justify-between rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200">
            <span>{errorBanner}</span>
            <button type="button" onClick={() => setErrorBanner("")}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
        <footer className="shrink-0 bg-[#F0F2F5] px-3 py-2.5 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.doc"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleResumeFile(file);
              }}
            />
            <button
              type="button"
              disabled={uploading || sending}
              onClick={() => fileInputRef.current?.click()}
              title="Upload resume (PDF or Word)"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm hover:bg-emerald-50 hover:text-whatsapp-header disabled:opacity-50"
            >
              <Paperclip className="h-5 w-5" />
            </button>

            <textarea
              rows={1}
              value={input}
              disabled={sending || uploading}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder="Ask about Alumnx programs, cohorts, or attach your resume..."
              className="max-h-32 flex-1 resize-none rounded-2xl bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none focus:ring-2 focus:ring-emerald-200"
            />

            <button
              type="button"
              disabled={!input.trim() || sending || uploading}
              onClick={() => void handleSendMessage()}
              title="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-whatsapp-header text-white shadow-sm transition hover:bg-whatsapp-darkHeader disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </footer>

        {/* Conversation-Level Cost Drawer */}
        {showCostDrawer && (
          <div className="absolute right-0 top-16 z-20 h-[calc(100%-4rem)] w-80 overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Conversation Cost Telemetry</h3>
              <button type="button" onClick={() => setShowCostDrawer(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Input Tokens</p>
                <p className="mt-0.5 text-sm font-bold">
                  {formatTokens(activeConvo?.totalInputTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Output Tokens</p>
                <p className="mt-0.5 text-sm font-bold">
                  {formatTokens(activeConvo?.totalOutputTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <p className="text-slate-500">Thinking Tokens</p>
                <p className="mt-0.5 text-sm font-bold">
                  {formatTokens(activeConvo?.totalThinkingTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-indigo-50 p-2.5">
                <p className="text-indigo-700">Est. Cost (USD)</p>
                <p className="mt-0.5 text-sm font-bold text-indigo-900">
                  {formatUsd(activeConvo?.totalCostUsd ?? 0)}
                </p>
              </div>
            </div>

            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Stage-Wise Totals
            </h4>
            {stageSummary.length === 0 ? (
              <p className="text-xs text-slate-400">No LLM calls yet in this conversation.</p>
            ) : (
              <div className="space-y-2">
                {stageSummary.map((s) => (
                  <div
                    key={s.stage}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-mono font-medium text-slate-800">{s.stage}</p>
                      <p className="text-[10px] text-slate-400">
                        {s.calls} call{s.calls > 1 ? "s" : ""} · {formatTokens(s.tokens)} tok
                      </p>
                    </div>
                    <span className="font-semibold text-indigo-700">{formatUsd(s.cost)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
