"use client";

import { memo } from "react";
import { Briefcase, ExternalLink, MapPin, Sparkles } from "lucide-react";
import type { JobCardPayload } from "@/db/schema";
import { cn } from "@/lib/utils";

export const JobCard = memo(function JobCard({ job }: { job: JobCardPayload }) {
  const scoreTone =
    job.matchScore >= 80
      ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-800"
      : job.matchScore >= 65
        ? "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-800"
        : "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-700 dark:text-slate-200 dark:ring-slate-600";

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80 p-3 transition-all duration-150 hover:border-indigo-300 hover:bg-white dark:border-whatsapp-nightBorder dark:bg-whatsapp-nightSidebar/80 dark:hover:border-indigo-500/70 dark:hover:bg-whatsapp-nightSidebar sm:p-3.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/80 dark:text-indigo-400 sm:h-9 sm:w-9">
            <Briefcase className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="break-words text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
              {job.title}
            </h4>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{job.company}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="h-3 w-3 shrink-0" />
                <span>
                  {job.location}
                  {job.workMode ? ` (${job.workMode})` : ""}
                </span>
              </span>
            </p>
          </div>
        </div>

        {/* Clean horizontal bar on mobile, stacked right column on desktop */}
        <div className="flex shrink-0 items-center justify-between gap-2 pt-0.5 sm:flex-col sm:items-end sm:justify-start sm:gap-1.5 sm:pt-0">
          <span
            title="Profile-to-role relevance score (not a hiring probability)"
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1",
              scoreTone,
            )}
          >
            {job.matchScore}% relevance
          </span>
          <a
            href={job.jobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-300 dark:hover:bg-indigo-900/70 sm:bg-transparent sm:p-0 sm:hover:bg-transparent sm:hover:underline dark:sm:bg-transparent"
          >
            View Job
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <p className="mt-2 break-words text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        {job.fitReason}
      </p>

      {(job.matchedSkills.length > 0 || job.missingSkills.length > 0) && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {job.matchedSkills.slice(0, 5).map((skill) => (
            <span
              key={`m-${skill}`}
              className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
            >
              ✓ {skill}
            </span>
          ))}
          {job.missingSkills.slice(0, 3).map((skill) => (
            <span
              key={`g-${skill}`}
              className="rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/70 dark:text-amber-300"
            >
              + Learn: {skill}
            </span>
          ))}
        </div>
      )}

      {job.upskillTip && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-indigo-50/70 px-2.5 py-1.5 text-[11px] text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span className="break-words">{job.upskillTip}</span>
        </div>
      )}
    </div>
  );
});
