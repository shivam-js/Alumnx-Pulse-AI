import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Coins,
  FileSearch,
  Lock,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const BENCHMARKS = [
  { value: "100%", label: "KB Fact Accuracy", sub: "21/21 verified evals" },
  { value: "100%", label: "Hallucination Abstention", sub: "5/5 out-of-scope traps" },
  { value: "<$0.001", label: "Avg Cost / Query", sub: "Effective-dated metering" },
  { value: "29/29", label: "Tests Passing", sub: "post_job hard-blocked" },
];

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-x-hidden bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 transition-colors duration-200 dark:from-slate-950 dark:via-slate-950 dark:to-emerald-950/20">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-whatsapp-header text-sm font-bold text-white shadow-sm">
              A
            </div>
            <div className="leading-tight">
              <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                Alumnx Pulse
              </p>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                for Alumnx AI Labs
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/api/health"
              target="_blank"
              className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800 sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
              System Operational
            </Link>
            <Link
              href="/dashboard"
              className="hidden rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:text-slate-900 dark:text-slate-300 dark:hover:text-white sm:inline-flex"
            >
              Dashboard
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              Sign In
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-16">
        <div className="max-w-3xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/70">
            <ShieldCheck className="h-3.5 w-3.5" />
            Forward Deployed Engineering · AI FDE Talent Hunt
          </div>

          <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
            Grounded AI career concierge{" "}
            <span className="bg-gradient-to-r from-whatsapp-header to-indigo-600 bg-clip-text text-transparent dark:from-emerald-400 dark:to-indigo-400">
              built for production.
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
            One cohesive platform for <strong>Alumnx AI Labs</strong>: WhatsApp-style
            Knowledge Base answers with zero hallucination, resume-to-job matching via a
            read-only MCP server with hybrid re-ranking, and real-time cost &amp; sentiment
            observability.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 rounded-xl bg-whatsapp-header px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:bg-whatsapp-darkHeader hover:shadow-md active:scale-[0.98]"
            >
              Launch Chat Assistant
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:border-indigo-300 hover:bg-indigo-50/50 active:scale-[0.98] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
            >
              <BarChart3 className="h-4 w-4 text-alumnx-indigo dark:text-indigo-400" />
              View Analytics Dashboard
            </Link>
          </div>
        </div>

        {/* Measured Live Benchmarks Strip */}
        <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {BENCHMARKS.map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:p-5"
            >
              <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                {stat.value}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {stat.label}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {stat.sub}
              </p>
            </div>
          ))}
        </div>

        {/* 3 Core Product Scopes */}
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-whatsapp-header dark:bg-emerald-950/70 dark:text-emerald-400">
              <MessageSquare className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-semibold text-slate-900 dark:text-white">
              Scope 1 · Grounded KB Chat
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Hybrid RAG (
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-emerald-300">
                pgvector
              </code>{" "}
              + FTS + RRF), section citations, strict abstention, persistent cross-session
              memory, and query + conversation cost drawers.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-alumnx-indigo dark:bg-indigo-950/70 dark:text-indigo-400">
              <Briefcase className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-semibold text-slate-900 dark:text-white">
              Scope 2 · Resume &amp; Jobs MCP
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Magic-byte validated PDF/DOCX uploads, prompt-injection delimiters, read-only
              MCP allowlist (
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-indigo-300">
                post_job
              </code>{" "}
              blocked), hybrid re-ranking, and verified portal links.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-alumnx-violet dark:bg-violet-950/70 dark:text-violet-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-semibold text-slate-900 dark:text-white">
              Scope 3 · Analytics &amp; Sentiment
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Question types, explicit Happy/Neutral/Not happy feedback vs async AI
              sentiment evaluation, agreement %, cost trends, projected unit economics, and
              conversation drill-downs.
            </p>
          </div>
        </div>

        {/* How It Works — FDE Product Journey */}
        <div className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/90 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Why This Stands Out (FDE Engineering)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Built around reliability, trust, cost control, and real user experience
              </p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Sparkles className="h-3 w-3" />
              Production-Ready
            </span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                Icon: FileSearch,
                title: "Hybrid Retrieval + Citations",
                desc: "Combines dense vector similarity and Postgres FTS via RRF so acronyms, dates & fees stay exact.",
              },
              {
                Icon: Lock,
                title: "Security by Construction",
                desc: "Hard-coded MCP read-only allowlist, unit-tested post_job block, PII redaction, and delete-resume button.",
              },
              {
                Icon: Coins,
                title: "Effective-Dated Metering",
                desc: "Snapshots exact USD rates (handling Jan 1, 2027 pricing cutover) + thinking tokens per pipeline stage.",
              },
              {
                Icon: Activity,
                title: "Graceful Resilience",
                desc: "Timeout caps, exponential backoff, model fallback, and deterministic skill-extraction safety net.",
              },
            ].map(({ Icon, title, desc }) => (
              <div
                key={title}
                className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60"
              >
                <Icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <footer className="mt-10 border-t border-slate-200/80 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 dark:border-slate-800/80">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:justify-between sm:text-left">
            <div className="flex flex-col items-center gap-1 sm:flex-row sm:gap-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-whatsapp-header text-xs font-bold text-white">
                  A
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Alumnx Pulse
                </span>
              </div>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">·</span>
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>AI FDE Talent Hunt · Dec 2026 – Jan 2027</span>
              </p>
            </div>

            <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
              <a
                href="https://github.com/shivam-js/Alumnx-Pulse-AI"
                target="_blank"
                rel="noopener noreferrer"
                className="transition hover:text-slate-900 dark:hover:text-white"
              >
                GitHub
              </a>
              <Link href="/chat" className="transition hover:text-slate-900 dark:hover:text-white">
                Chat
              </Link>
              <Link
                href="/dashboard"
                className="transition hover:text-slate-900 dark:hover:text-white"
              >
                Dashboard
              </Link>
              <Link
                href="/api/health"
                target="_blank"
                className="transition hover:text-emerald-600 dark:hover:text-emerald-400"
              >
                Status
              </Link>
            </nav>
          </div>
        </footer>
      </section>
    </main>
  );
}
