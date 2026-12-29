import { MessageSquare, BarChart3, ShieldCheck, Briefcase } from "lucide-react";

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-50 px-6 py-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
          <ShieldCheck className="h-3.5 w-3.5" />
          Alumnx AI Labs — AI FDE Talent Hunt
        </div>

        <h1 className="text-4xl font-bold tracking-tight text-slate-900">
          Alumnx Pulse
        </h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">
          Grounded AI Career Concierge &amp; Observability Platform. Core AI,
          effective-dated cost metering, Hybrid RAG, Resume Validation, and
          Read-Only MCP Allowlist modules are initialized and verified.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <MessageSquare className="h-6 w-6 text-whatsapp-header" />
            <h2 className="mt-3 font-semibold text-slate-900">Scope 1: KB Chat</h2>
            <p className="mt-1 text-sm text-slate-600">
              WhatsApp-style chat, Hybrid RAG (pgvector + FTS + RRF), strict
              abstention, and stage-wise cost tracking.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Briefcase className="h-6 w-6 text-alumnx-indigo" />
            <h2 className="mt-3 font-semibold text-slate-900">
              Scope 2: Resume &amp; Jobs
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Magic-byte validated PDF/DOCX uploads, read-only MCP allowlist
              (blocks post_job), and hybrid job re-ranking.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <BarChart3 className="h-6 w-6 text-alumnx-violet" />
            <h2 className="mt-3 font-semibold text-slate-900">
              Scope 3: Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Question types, Human Provided vs AI Evaluated sentiment, token
              trends, and conversation drill-downs.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
