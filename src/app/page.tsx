import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, MessageSquare, ShieldCheck } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 px-6 py-10 transition-colors duration-200 dark:from-slate-950 dark:via-slate-950 dark:to-emerald-950/20">
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
            <ShieldCheck className="h-3.5 w-3.5" />
            Alumnx AI Labs · AI FDE Talent Hunt
          </div>
          <ThemeToggle />
        </div>

        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
          Alumnx Pulse
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
          Grounded WhatsApp-style AI career concierge with strict Knowledge Base RAG,
          read-only Alumnx Jobs MCP matching &amp; hybrid re-ranking, effective-dated token
          cost observability, and dual-source sentiment analytics.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/chat"
            className="inline-flex items-center gap-2 rounded-xl bg-whatsapp-header px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-whatsapp-darkHeader active:scale-[0.98]"
          >
            Open Chat Assistant
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm transition-all duration-150 hover:border-indigo-300 hover:bg-indigo-50/50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
          >
            <BarChart3 className="h-4 w-4 text-alumnx-indigo dark:text-indigo-400" />
            Analytics Dashboard
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            Sign In
          </Link>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <MessageSquare className="h-6 w-6 text-whatsapp-header dark:text-emerald-400" />
            <h2 className="mt-3 font-semibold text-slate-900 dark:text-white">
              Scope 1: KB Chat &amp; Cost
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Hybrid RAG (
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-emerald-300">
                pgvector
              </code>{" "}
              + FTS + RRF), strict abstention on missing facts, persistent cross-session
              memory, and query + conversation cost breakdowns.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <Briefcase className="h-6 w-6 text-alumnx-indigo dark:text-indigo-400" />
            <h2 className="mt-3 font-semibold text-slate-900 dark:text-white">
              Scope 2: Resume &amp; Jobs
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              In-chat PDF/DOCX uploads, magic-byte &amp; injection hardening, read-only MCP
              allowlist (
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-indigo-300">
                post_job
              </code>{" "}
              blocked), hybrid re-ranking, and verified portal links.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <BarChart3 className="h-6 w-6 text-alumnx-violet dark:text-violet-400" />
            <h2 className="mt-3 font-semibold text-slate-900 dark:text-white">
              Scope 3: Analytics &amp; Sentiment
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Question types, explicit Happy/Neutral/Not happy feedback vs async AI
              sentiment evaluation, agreement %, cost trends, and conversation drill-downs.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
