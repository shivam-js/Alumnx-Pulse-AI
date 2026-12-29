"use client";

import { useEffect, useState } from "react";

const CHAT_PHRASES = [
  "Thinking",
  "Checking Alumnx details",
  "Putting your answer together",
  "Almost ready",
];

const RESUME_PHRASES = [
  "Reading your resume",
  "Spotting your top skills",
  "Finding matching roles",
  "Ranking your best fits",
  "Adding match insights",
];

/**
 * Calm, human-friendly typing indicator with rotating micro-copy and a subtle
 * elapsed counter (appears only after 3s) so users feel reassured while waiting.
 */
export function TypingBubble({ mode }: { mode: "chat" | "resume" }) {
  const phrases = mode === "resume" ? RESUME_PHRASES : CHAT_PHRASES;
  const intervalMs = mode === "resume" ? 2800 : 2200;

  const [phraseIdx, setPhraseIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setPhraseIdx(0);
    setElapsedSec(0);

    const phraseTimer = setInterval(() => {
      setPhraseIdx((prev) => (prev + 1) % phrases.length);
    }, intervalMs);

    const clockTimer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => {
      clearInterval(phraseTimer);
      clearInterval(clockTimer);
    };
  }, [mode, phrases.length, intervalMs]);

  return (
    <div className="flex animate-fade-in justify-start" role="status" aria-live="polite">
      <div className="inline-flex max-w-[90%] items-center gap-2.5 rounded-2xl rounded-tl-sm bg-white px-4 py-3 shadow-sm dark:bg-whatsapp-nightPanel">
        <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:-0.3s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500 [animation-delay:-0.15s]" />
          <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-500" />
        </span>

        <span
          key={phraseIdx}
          className="animate-fade-in text-xs font-medium text-slate-600 dark:text-slate-300"
        >
          {phrases[phraseIdx]}...
        </span>

        {elapsedSec >= 3 && (
          <span className="shrink-0 text-[10px] font-medium tabular-nums text-slate-400">
            {elapsedSec}s
          </span>
        )}
      </div>
    </div>
  );
}
