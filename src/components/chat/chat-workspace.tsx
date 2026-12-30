"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  BarChart3,
  Check,
  Coins,
  Home,
  Loader2,
  LogOut,
  Menu,
  MessageSquarePlus,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { cn, formatTokens, formatUsd } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { MessageItem } from "./message-item";
import { TypingBubble } from "./typing-bubble";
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

interface CachedConvoDetail {
  conversation: UiConversation;
  messages: UiMessage[];
  usageEvents: UiUsageEvent[];
  feedbackMap: Record<string, UiFeedback>;
  activeResume: UiActiveResume | null;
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

export function ChatWorkspace({
  user,
}: {
  user: { userId: string; name: string; email: string };
}) {
  const router = useRouter();
  const [conversations, setConversations] = useState<UiConversation[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeConvo, setActiveConvo] = useState<UiConversation | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [usageEvents, setUsageEvents] = useState<UiUsageEvent[]>([]);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, UiFeedback>>({});
  const [activeResume, setActiveResume] = useState<UiActiveResume | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const [errorBanner, setErrorBanner] = useState("");
  const [expandedTokenId, setExpandedTokenId] = useState<string | null>(null);
  const [showCostDrawer, setShowCostDrawer] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Inline rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  // Stale-while-revalidate client cache for 0ms instant chat switching!
  const detailCacheRef = useRef<Map<string, CachedConvoDetail>>(new Map());
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollAreaRef = useRef<HTMLElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const smoothScrollNextRef = useRef(false);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    endRef.current?.scrollIntoView({ behavior });
  }, []);

  const applyDetail = useCallback((detail: CachedConvoDetail) => {
    setActiveConvo(detail.conversation);
    setMessages(detail.messages);
    setUsageEvents(detail.usageEvents);
    setFeedbackMap(detail.feedbackMap);
    setActiveResume(detail.activeResume);
  }, []);

  const loadConversations = useCallback(async () => {
    const res = await fetch("/api/conversations");
    if (!res.ok) return [];
    const data = await res.json();
    const list = (data.conversations ?? []) as UiConversation[];
    setConversations(list);
    return list;
  }, []);

  const loadConversationDetail = useCallback(
    async (id: string, opts?: { instantCache?: boolean; silent?: boolean }) => {
      // Cancel any in-flight request from a previous rapid click
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const cached = detailCacheRef.current.get(id);
      if (opts?.instantCache && cached) {
        applyDetail(cached);
        setLoadingThread(false);
      } else if (!opts?.silent && !cached) {
        setLoadingThread(true);
      }

      try {
        const res = await fetch(`/api/conversations/${id}`, { signal: controller.signal });
        if (!res.ok) return;
        const data = await res.json();

        const fb: Record<string, UiFeedback> = {};
        for (const ev of (data.feedbackEvents ?? []) as UiFeedback[]) {
          if (!ev.messageId) continue;
          if (!fb[ev.messageId] || ev.source === "HUMAN_PROVIDED") {
            fb[ev.messageId] = ev;
          }
        }

        const detail: CachedConvoDetail = {
          conversation: data.conversation,
          messages: data.messages ?? [],
          usageEvents: data.usageEvents ?? [],
          feedbackMap: fb,
          activeResume: data.activeResume ?? null,
        };
        detailCacheRef.current.set(id, detail);

        // Only update visible state if this request wasn't superseded
        if (!controller.signal.aborted) {
          applyDetail(detail);
          setConversations((prev) =>
            prev.map((c) => (c.id === detail.conversation.id ? detail.conversation : c)),
          );
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setErrorBanner("Could not refresh chat history. Please check connection.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingThread(false);
        }
      }
    },
    [applyDetail],
  );

  useEffect(() => {
    void (async () => {
      const list = await loadConversations();
      if (list[0]) {
        setActiveId(list[0].id);
        smoothScrollNextRef.current = false;
        await loadConversationDetail(list[0].id);
      }
    })();
    return () => abortRef.current?.abort();
  }, [loadConversations, loadConversationDetail]);

  useEffect(() => {
    if (loadingThread) return;
    scrollToBottom(smoothScrollNextRef.current ? "smooth" : "auto");
    smoothScrollNextRef.current = false;
  }, [messages.length, statusText, loadingThread, scrollToBottom]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  // Network awareness so users get a calm indicator if connection drops
  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // Restore desktop sidebar preference (hydration-safe) & wire Ctrl/Cmd+B shortcut
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("alumnx-pulse-sidebar-open");
      if (saved === "0") setDesktopSidebarOpen(false);
    } catch {
      // Ignore storage access errors
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        if (window.innerWidth >= 768) {
          setDesktopSidebarOpen((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem("alumnx-pulse-sidebar-open", next ? "1" : "0");
            } catch {
              // Ignore storage errors
            }
            return next;
          });
        } else {
          setMobileSidebarOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleDesktopSidebar = useCallback(() => {
    setDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("alumnx-pulse-sidebar-open", next ? "1" : "0");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  function handleSelectConversation(id: string) {
    setMobileSidebarOpen(false);
    setShowScrollBottom(false);
    if (id === activeId) return;
    setErrorBanner("");
    setExpandedTokenId(null);
    setActiveId(id);
    smoothScrollNextRef.current = false;
    void loadConversationDetail(id, { instantCache: true });
  }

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

  // 0ms INSTANT New Chat — no blocking network call & zero orphan empty rows in DB!
  // The database conversation row is created lazily on the first sent message/upload.
  function handleNewChat() {
    abortRef.current?.abort();
    setErrorBanner("");
    setLastFailedPrompt(null);
    setMobileSidebarOpen(false);
    setShowScrollBottom(false);
    setExpandedTokenId(null);
    setActiveId(null);
    setActiveConvo(null);
    setMessages([]);
    setUsageEvents([]);
    setFeedbackMap({});
    setActiveResume(null);
    setLoadingThread(false);
    textareaRef.current?.focus();
  }

  async function handleRenameSubmit(id: string) {
    const nextTitle = editingTitle.trim();
    setEditingId(null);
    if (!nextTitle) return;

    // Optimistic update
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: nextTitle } : c)),
    );
    if (activeConvo?.id === id) {
      setActiveConvo({ ...activeConvo, title: nextTitle });
    }
    const cached = detailCacheRef.current.get(id);
    if (cached) {
      cached.conversation = { ...cached.conversation, title: nextTitle };
    }

    await fetch(`/api/conversations/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: nextTitle }),
    });
  }

  async function handleDeleteChat(id: string) {
    // Optimistic removal for instant responsiveness
    detailCacheRef.current.delete(id);
    const next = conversations.filter((c) => c.id !== id);
    setConversations(next);

    if (activeId === id) {
      if (next[0]) {
        setActiveId(next[0].id);
        void loadConversationDetail(next[0].id, { instantCache: true });
      } else {
        setActiveId(null);
        setActiveConvo(null);
        setMessages([]);
        setUsageEvents([]);
        setFeedbackMap({});
        setActiveResume(null);
      }
    }

    await fetch(`/api/conversations/${id}`, { method: "DELETE" });
  }

  async function handleSendMessage(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;

    setErrorBanner("");
    setLastFailedPrompt(null);
    setInput("");
    setSending(true);
    setStatusText("Understanding your question...");
    smoothScrollNextRef.current = true;

    try {
      const convoId = await ensureConversation();
      // Optimistically auto-title a "New Chat" in the sidebar immediately!
      const autoTitle = text.slice(0, 60);
      setConversations((prev) =>
        prev.map((c) => (c.id === convoId && c.title === "New Chat" ? { ...c, title: autoTitle } : c)),
      );
      setActiveConvo((prev) =>
        prev && prev.id === convoId && prev.title === "New Chat"
          ? { ...prev, title: autoTitle }
          : prev,
      );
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
        setLastFailedPrompt(text);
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
            setLastFailedPrompt(text);
          } else if (ev === "message") {
            // Instant 0ms render directly from the SSE payload (no blocking DB refetch!)
            smoothScrollNextRef.current = true;
            const aiMsg: UiMessage = {
              id: payload.messageId,
              role: "assistant",
              content: payload.content,
              questionCategory: payload.questionCategory,
              citations: payload.citations ?? [],
              jobCards: payload.jobCards ?? [],
              abstained: payload.abstained,
              latencyMs: payload.latencyMs,
              createdAt: new Date().toISOString(),
            };
            const newUsage: UiUsageEvent[] = ((payload.telemetry ?? []) as Array<{
              stage: string;
              latencyMs: number;
              cost: {
                modelId: string;
                inputTokens: number;
                cachedTokens: number;
                outputTokens: number;
                thinkingTokens: number;
                totalTokens: number;
                estimatedCostUsd: number;
              };
            }>).map((rec) => ({
              messageId: payload.messageId,
              stage: rec.stage,
              modelId: rec.cost.modelId,
              inputTokens: rec.cost.inputTokens,
              cachedTokens: rec.cost.cachedTokens,
              outputTokens: rec.cost.outputTokens,
              thinkingTokens: rec.cost.thinkingTokens,
              totalTokens: rec.cost.totalTokens,
              estimatedCostUsd: rec.cost.estimatedCostUsd,
              latencyMs: rec.latencyMs,
            }));
            setMessages((prev) => [...prev, aiMsg]);
            if (newUsage.length > 0) {
              setUsageEvents((prev) => [...prev, ...newUsage]);
            }
            setActiveConvo((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                totalInputTokens: prev.totalInputTokens + (payload.totals?.inputTokens ?? 0),
                totalOutputTokens: prev.totalOutputTokens + (payload.totals?.outputTokens ?? 0),
                totalThinkingTokens:
                  prev.totalThinkingTokens + (payload.totals?.thinkingTokens ?? 0),
                totalCostUsd:
                  Number(prev.totalCostUsd) + Number(payload.totals?.costUsd ?? 0),
              };
            });
          } else if (ev === "done") {
            // Quiet background sync once async AI_EVALUATED sentiment is saved
            void loadConversationDetail(convoId, { silent: true });
            void loadConversations();
          }
        }
      }
    } catch {
      setErrorBanner("Connection interrupted. Please check your internet and try again.");
      setLastFailedPrompt(text);
    } finally {
      setSending(false);
      setStatusText("");
    }
  }

  async function handleResumeFile(file: File) {
    setErrorBanner("");
    setUploading(true);
    setStatusText("Analyzing resume & matching roles...");
    smoothScrollNextRef.current = true;
    const tempDocId = `temp-doc-${Date.now()}`;

    // Show optimistic PDF/DOC bubble IMMEDIATELY so even on an empty New Chat
    // the user gets instant visual confirmation & live upload animation!
    setMessages((prev) => [
      ...prev,
      {
        id: tempDocId,
        role: "user",
        content: `Uploading resume: ${file.name}`,
        createdAt: new Date().toISOString(),
        attachmentMeta: {
          resumeId: tempDocId,
          filename: file.name,
          mimeType: file.type || "application/pdf",
          sizeBytes: file.size,
          status: "uploading",
        },
      },
    ]);

    try {
      const convoId = await ensureConversation();
      const form = new FormData();
      form.append("file", file);
      form.append("conversationId", convoId);

      const res = await fetch("/api/resumes/upload", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setErrorBanner(data.error ?? "Resume upload failed.");
        setMessages((prev) => prev.filter((m) => m.id !== tempDocId));
        return;
      }
      await loadConversationDetail(convoId, { silent: true });
      void loadConversations();
      setTimeout(() => {
        void loadConversationDetail(convoId, { silent: true });
      }, 3000);
    } catch {
      setErrorBanner("Resume upload failed due to a network error.");
      setMessages((prev) => prev.filter((m) => m.id !== tempDocId));
    } finally {
      setUploading(false);
      setStatusText("");
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  const handleToggleExpand = useCallback((msgId: string) => {
    setExpandedTokenId((prev) => (prev === msgId ? null : msgId));
  }, []);

  const handleFeedback = useCallback(
    (messageId: string, sentiment: "HAPPY" | "NEUTRAL" | "NOT_HAPPY") => {
      if (!activeId) return;
      setFeedbackMap((prev) => {
        const next: Record<string, UiFeedback> = {
          ...prev,
          [messageId]: { messageId, source: "HUMAN_PROVIDED", sentiment },
        };
        const cached = detailCacheRef.current.get(activeId);
        if (cached) cached.feedbackMap = next;
        return next;
      });
      void fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: activeId, messageId, sentiment }),
      });
    },
    [activeId],
  );

  async function handleDeleteResume() {
    if (!activeResume) return;
    const res = await fetch(`/api/resumes/${activeResume.id}`, { method: "DELETE" });
    if (res.ok) {
      setActiveResume(null);
      if (activeId) await loadConversationDetail(activeId, { silent: true });
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const handleQuickPrompt = useCallback(
    (prompt: string) => {
      void handleSendMessage(prompt);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeId, sending],
  );

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role === "assistant") return messages[i]!.id;
    }
    return null;
  }, [messages]);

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

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-whatsapp-nightSidebar">
      {/* Sidebar Header */}
      <div className="flex h-16 shrink-0 items-center justify-between bg-whatsapp-header px-3.5 text-white dark:bg-whatsapp-nightPanel">
        <div className="flex items-center gap-2">
          <Link
            href="/"
            title="Back to Home"
            aria-label="Back to Home"
            className="rounded-lg p-1.5 transition hover:bg-white/15"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-bold text-whatsapp-header">
            A
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Alumnx Pulse</p>
            <p className="max-w-[115px] truncate text-[11px] text-emerald-100 dark:text-slate-300">
              {user.name}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleNewChat}
            title="New chat"
            aria-label="New chat"
            className="rounded-lg p-2 transition hover:bg-white/15 active:scale-95"
          >
            <MessageSquarePlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 transition hover:bg-white/15 active:scale-95"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            title="Close sidebar"
            aria-label="Close sidebar"
            className="rounded-lg p-2 transition hover:bg-white/15 active:scale-95 md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search + Quick Nav */}
      <div className="border-b border-slate-100 p-3 dark:border-whatsapp-nightBorder">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className="w-full rounded-lg bg-slate-100 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:ring-2 focus:ring-emerald-200 dark:bg-whatsapp-nightPanel dark:text-slate-100 dark:focus:ring-emerald-700"
          />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel/70 dark:text-slate-300 dark:hover:bg-whatsapp-nightPanel dark:hover:text-white"
          >
            <Home className="h-3.5 w-3.5" />
            Home
          </Link>
          <Link
            href="/dashboard"
            className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel/70 dark:text-slate-300 dark:hover:bg-whatsapp-nightPanel dark:hover:text-white"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Dashboard
          </Link>
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto">
        {filteredConvos.length === 0 ? (
          <p className="px-4 py-8 text-center text-xs text-slate-400">
            No conversations yet. Start chatting!
          </p>
        ) : (
          filteredConvos.map((convo) => {
            const selected = convo.id === activeId;
            const isEditing = editingId === convo.id;
            return (
              <div
                key={convo.id}
                onClick={() => !isEditing && handleSelectConversation(convo.id)}
                className={cn(
                  "group flex cursor-pointer items-start justify-between gap-2 border-b border-slate-100 px-4 py-3 transition-colors duration-150 hover:bg-slate-50 dark:border-whatsapp-nightBorder/60 dark:hover:bg-whatsapp-nightPanel/60",
                  selected &&
                    "bg-emerald-50/80 hover:bg-emerald-50/80 dark:bg-whatsapp-nightPanel dark:hover:bg-whatsapp-nightPanel",
                )}
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleRenameSubmit(convo.id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        className="w-full rounded bg-white px-2 py-0.5 text-xs text-slate-900 ring-1 ring-emerald-400 outline-none dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameSubmit(convo.id)}
                        className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {convo.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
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
                    </>
                  )}
                </div>

                {!isEditing && (
                  <div className="hidden items-center gap-0.5 group-hover:flex">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(convo.id);
                        setEditingTitle(convo.title);
                      }}
                      title="Rename chat"
                      aria-label="Rename chat"
                      className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-white"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteChat(convo.id);
                      }}
                      title="Delete chat"
                      aria-label="Delete chat"
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 flex h-[100dvh] w-full overflow-hidden bg-slate-100 dark:bg-whatsapp-nightBg">
      {/* Desktop Collapsible Sidebar (smooth glass-like slide, fixed inner width so text never reflows) */}
      <aside
        aria-hidden={!desktopSidebarOpen}
        className={cn(
          "hidden shrink-0 overflow-hidden border-r border-slate-200 transition-[width,opacity,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:border-whatsapp-nightBorder md:block",
          desktopSidebarOpen
            ? "w-80 opacity-100"
            : "pointer-events-none w-0 border-r-0 opacity-0",
        )}
      >
        <div className="h-full w-80 min-w-[20rem]">{sidebarContent}</div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 flex animate-fade-in bg-slate-900/50 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div
            className="h-full w-80 max-w-[85vw] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main WhatsApp Chat Column */}
      <div
        className={cn(
          "wa-wallpaper relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden transition-colors duration-200",
          dragOver && "ring-4 ring-inset ring-emerald-400",
        )}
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
        {/* Drag-and-drop overlay */}
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-emerald-500/15 backdrop-blur-[2px]">
            <div className="rounded-2xl bg-white px-6 py-4 text-center shadow-xl ring-2 ring-emerald-500 dark:bg-whatsapp-nightPanel">
              <Paperclip className="mx-auto h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                Drop your PDF or DOCX resume here
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Analyzed securely · matched via read-only MCP
              </p>
            </div>
          </div>
        )}

        {/* Top Bar (Mobile-First, Zero Overflow!) */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-2 overflow-hidden bg-whatsapp-header px-2.5 text-white shadow-sm dark:bg-whatsapp-nightPanel sm:h-16 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open chat history"
              className="shrink-0 rounded-lg p-1.5 transition hover:bg-white/15 active:scale-95 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleDesktopSidebar}
              aria-label={desktopSidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              aria-expanded={desktopSidebarOpen}
              title={
                desktopSidebarOpen
                  ? "Hide sidebar (Ctrl+B)"
                  : "Show sidebar (Ctrl+B)"
              }
              className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white/95 ring-1 ring-white/15 transition-all duration-150 hover:bg-white/20 hover:ring-white/30 active:scale-95 md:inline-flex"
            >
              {desktopSidebarOpen ? (
                <PanelLeftClose className="h-[18px] w-[18px]" />
              ) : (
                <PanelLeftOpen className="h-[18px] w-[18px]" />
              )}
            </button>
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="New chat"
                title="New chat"
                className="hidden h-9 w-9 shrink-0 animate-fade-in items-center justify-center rounded-xl bg-white/10 text-white/95 ring-1 ring-white/15 transition-all duration-150 hover:bg-white/20 hover:ring-white/30 active:scale-95 md:inline-flex"
              >
                <MessageSquarePlus className="h-[18px] w-[18px]" />
              </button>
            )}
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sm font-bold text-whatsapp-header sm:h-10 sm:w-10 sm:text-base">
              A
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <h1 className="truncate text-[14px] font-semibold sm:text-base">
                Alumnx AI Labs Assistant
              </h1>
              <p className="flex items-center gap-1.5 text-[11px] text-emerald-100 dark:text-emerald-300/90">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />
                online
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {activeResume && (
              <button
                type="button"
                onClick={() => void handleDeleteResume()}
                title="Purge uploaded resume data"
                className="hidden items-center gap-1 rounded-xl bg-white/15 px-2.5 py-2 text-xs font-medium transition hover:bg-rose-500/80 sm:inline-flex"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Resume
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowCostDrawer((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-xl bg-white/15 px-2 text-[11px] font-semibold transition hover:bg-white/25 active:scale-95 sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              <Coins className="h-3.5 w-3.5 shrink-0" />
              <span>{activeConvo ? formatUsd(activeConvo.totalCostUsd) : "$0.00"}</span>
            </button>
            <ThemeToggle variant="overlay" className="h-8 w-8 sm:h-9 sm:w-9" />
          </div>
        </header>

        {/* Messages Area */}
        <main
          ref={scrollAreaRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
            setShowScrollBottom(distFromBottom > 240);
          }}
          className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-2.5 py-3 sm:px-6 sm:py-4"
        >
          {loadingThread ? (
            <div className="mx-auto flex max-w-3xl flex-col gap-3">
              <div className="ml-auto h-10 w-52 animate-pulse rounded-2xl rounded-tr-sm bg-emerald-200/70 dark:bg-emerald-900/40" />
              <div className="h-28 w-80 max-w-[80%] animate-pulse rounded-2xl rounded-tl-sm bg-white/80 dark:bg-whatsapp-nightPanel/80" />
              <div className="ml-auto h-10 w-44 animate-pulse rounded-2xl rounded-tr-sm bg-emerald-200/70 dark:bg-emerald-900/40" />
            </div>
          ) : messages.length === 0 && !uploading && !sending ? (
            <div className="mx-auto mt-10 max-w-xl animate-fade-slide-up text-center sm:mt-16">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-whatsapp-header text-2xl font-bold text-white shadow-md">
                A
              </div>
              <h2 className="text-xl font-bold text-slate-800 dark:text-white sm:text-2xl">
                Hi {user.name.split(" ")[0]}, how can I help?
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Ask about Alumnx programs &amp; cohorts, or attach your resume to find matching jobs.
              </p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSendMessage(prompt)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-medium text-slate-700 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-emerald-50/60 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel dark:text-slate-200 dark:hover:border-emerald-600 dark:hover:bg-slate-700"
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
                return (
                  <MessageItem
                    key={msg.id}
                    msg={msg}
                    isLatestAssistant={!sending && !uploading && msg.id === lastAssistantId}
                    showDatePill={curDate !== prevDate}
                    dateLabel={curDate}
                    usage={usageByMessage.get(msg.id) ?? []}
                    feedback={feedbackMap[msg.id]}
                    isExpanded={expandedTokenId === msg.id}
                    onToggleExpand={handleToggleExpand}
                    onFeedback={handleFeedback}
                    onQuickPrompt={handleQuickPrompt}
                  />
                );
              })}

              {(sending || uploading) && (
                <TypingBubble mode={uploading ? "resume" : "chat"} />
              )}

              <div ref={endRef} />
            </div>
          )}
        </main>

        {/* Scroll to bottom button (only when scrolled up in a populated thread) */}
        {showScrollBottom && messages.length > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom("smooth")}
            aria-label="Scroll to latest message"
            className="absolute bottom-20 right-5 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-slate-50 active:scale-95 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel dark:text-slate-200"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
        )}

        {!isOnline && (
          <div className="mx-auto mb-2 flex w-[calc(100%-1.5rem)] max-w-3xl animate-fade-in items-center justify-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/80 dark:text-amber-200 dark:ring-amber-800">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>You&apos;re offline — reconnect to send messages.</span>
          </div>
        )}

        {errorBanner && (
          <div className="mx-auto mb-2 flex w-[calc(100%-1.5rem)] max-w-3xl animate-fade-in items-center justify-between gap-2 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/80 dark:text-rose-200 dark:ring-rose-800">
            <span className="min-w-0 flex-1 break-words">{errorBanner}</span>
            <div className="flex shrink-0 items-center gap-1.5">
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => void handleSendMessage(lastFailedPrompt)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2 py-1 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-200 dark:bg-rose-900/70 dark:text-rose-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => {
                  setErrorBanner("");
                  setLastFailedPrompt(null);
                }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Composer (pinned cleanly at bottom on iOS/Android & desktop) */}
        <footer className="w-full shrink-0 border-t border-slate-200/60 bg-[#F0F2F5] px-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-2 transition-colors duration-200 dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel sm:px-6 sm:py-3">
          <div className="mx-auto flex w-full min-w-0 max-w-3xl items-center gap-2">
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
              aria-label="Upload resume"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-slate-600 shadow-sm transition hover:bg-emerald-50 hover:text-whatsapp-header active:scale-95 disabled:opacity-70 dark:bg-whatsapp-nightSidebar dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-emerald-300 sm:h-11 sm:w-11"
            >
              {uploading ? (
                <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              ) : (
                <Paperclip className="h-5 w-5" />
              )}
            </button>

            <textarea
              ref={textareaRef}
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
              placeholder="Type a message"
              className="max-h-28 min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl bg-white px-4 py-2.5 text-sm leading-snug text-slate-900 shadow-sm outline-none transition focus:ring-2 focus:ring-emerald-200 dark:bg-whatsapp-nightSidebar dark:text-white dark:placeholder-slate-400 dark:focus:ring-emerald-700"
            />

            <button
              type="button"
              disabled={!input.trim() || sending || uploading}
              onClick={() => void handleSendMessage()}
              title="Send message"
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-whatsapp-header text-white shadow-sm transition hover:bg-whatsapp-darkHeader active:scale-95 disabled:opacity-40 sm:h-11 sm:w-11"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </footer>

        {/* Conversation-Level Cost Drawer */}
        {showCostDrawer && (
          <div className="absolute right-0 top-16 z-20 h-[calc(100%-4rem)] w-80 animate-fade-in overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-xl dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightSidebar">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Conversation Cost Telemetry
              </h3>
              <button type="button" onClick={() => setShowCostDrawer(false)}>
                <X className="h-4 w-4 text-slate-500 dark:text-slate-300" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-whatsapp-nightPanel">
                <p className="text-slate-500 dark:text-slate-400">Input Tokens</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {formatTokens(activeConvo?.totalInputTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-whatsapp-nightPanel">
                <p className="text-slate-500 dark:text-slate-400">Output Tokens</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {formatTokens(activeConvo?.totalOutputTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-whatsapp-nightPanel">
                <p className="text-slate-500 dark:text-slate-400">Thinking Tokens</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                  {formatTokens(activeConvo?.totalThinkingTokens ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-indigo-50 p-2.5 dark:bg-indigo-950/70">
                <p className="text-indigo-700 dark:text-indigo-300">Est. Cost (USD)</p>
                <p className="mt-0.5 text-sm font-bold text-indigo-900 dark:text-indigo-200">
                  {formatUsd(activeConvo?.totalCostUsd ?? 0)}
                </p>
              </div>
            </div>

            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Stage-Wise Totals
            </h4>
            {stageSummary.length === 0 ? (
              <p className="text-xs text-slate-400">No LLM calls yet in this conversation.</p>
            ) : (
              <div className="space-y-2">
                {stageSummary.map((s) => (
                  <div
                    key={s.stage}
                    className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-xs dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightPanel/60"
                  >
                    <div>
                      <p className="font-mono font-medium text-slate-800 dark:text-slate-100">
                        {s.stage}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {s.calls} call{s.calls > 1 ? "s" : ""} · {formatTokens(s.tokens)} tok
                      </p>
                    </div>
                    <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                      {formatUsd(s.cost)}
                    </span>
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
