"use client";

import { Briefcase, ExternalLink, MapPin, Sparkles } from "lucide-react";
import type { JobCardPayload } from "@/db/schema";
import { cn } from "@/lib/utils";

export function JobCard({ job }: { job: JobCardPayload }) {
  const scoreTone =
    job.matchScore >= 80
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
      : job.matchScore >= 65
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : "bg-slate-100 text-slate-700 ring-slate-200";

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 transition hover:border-indigo-200 hover:bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Briefcase className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h4 className="truncate text-sm font-semibold text-slate-900">{job.title}</h4>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <span className="font-medium">{job.company}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3" />
                {job.location}
                {job.workMode ? ` (${job.workMode})` : ""}
              </span>
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1",
              scoreTone,
            )}
          >
            {job.matchScore}% match
          </span>
          <a
            href={job.jobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:underline"
          >
            View Job
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-700">{job.fitReason}</p>

      {(job.matchedSkills.length > 0 || job.missingSkills.length > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {job.matchedSkills.slice(0, 5).map((skill) => (
            <span
              key={`m-${skill}`}
              className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700"
            >
              ✓ {skill}
            </span>
          ))}
          {job.missingSkills.slice(0, 3).map((skill) => (
            <span
              key={`g-${skill}`}
              className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700"
            >
              + Learn: {skill}
            </span>
          ))}
        </div>
      )}

      {job.upskillTip && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-indigo-50/70 px-2.5 py-1.5 text-[11px] text-indigo-800">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span>{job.upskillTip}</span>
        </div>
      )}
    </div>
  );
}
