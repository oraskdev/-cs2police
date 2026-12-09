"use client";
import { useState } from "react";
import type { SurveyContext } from "@/lib/feedback-shared";

const LABELS = ["Not useful", "Slightly useful", "Useful", "Very useful", "Extremely useful"];

/** Optional, one-question survey. Answers are only ever shown to staff as totals. */
export function UsefulnessPrompt({ context, question = "How useful was this page?" }: { context: SurveyContext; question?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "hidden">("idle");
  const [err, setErr] = useState<string | null>(null);
  if (state === "hidden") return null;

  async function answer(score: number) {
    setState("busy");
    try {
      const r = await fetch("/api/feedback/survey", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ context, score }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "Your answer could not be saved.");
      setState("done");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Your answer could not be saved.");
      setState("error");
    }
  }

  return (
    <div className="panel p-4" data-testid="usefulness-prompt">
      {state === "done" ? <p role="status" className="text-sm text-mute">Thanks for answering.</p> : (
        <fieldset>
          <legend className="text-sm font-semibold text-silver">{question} <span className="font-normal text-dim">(optional)</span></legend>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {LABELS.map((l, i) => (
              <button key={l} type="button" className="btn btn-ghost btn-sm" disabled={state === "busy"} onClick={() => void answer(i + 1)} aria-label={`${i + 1} of 5: ${l}`} title={l}>{i + 1}</button>
            ))}
            <button type="button" className="text-xs text-dim underline underline-offset-2 hover:text-silver" onClick={() => setState("hidden")}>No thanks</button>
          </div>
          <p className="mt-1 text-xs text-dim">1 = not useful, 5 = extremely useful.</p>
          {state === "error" && err && <p role="status" className="mt-1 text-xs text-danger">{err}</p>}
        </fieldset>
      )}
    </div>
  );
}
