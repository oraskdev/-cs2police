"use client";
import { useState } from "react";
import type { Locale } from "@/i18n/config";

export function Action({
  locale,
  matchId,
  label,
  error,
  terms,
  plan,
}: {
  locale: Locale;
  matchId?: number;
  label: string;
  error: string;
  terms?: string;
  plan?: "premium" | "ultimate";
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setFailed(false);
        try {
          const response = await fetch("/api/predictions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              matchId ? { action: "unlock", locale, matchId } : { action: "invoice", plan, acceptTerms: true },
            ),
          });
          if (!response.ok) throw new Error();
          const data = await response.json();
          if (matchId) {
            window.location.hash = "match-" + matchId;
            window.location.reload();
          } else window.location.assign(data.url);
        } catch {
          setFailed(true);
          setBusy(false);
        }
      }}
    >
      {terms && (
        <label className="flex items-start gap-2 text-sm text-mute">
          <input type="checkbox" required className="mt-1" />
          <span>
            {terms}{" "}
            <a className="underline" href="/terms" target="_blank" rel="noopener">
              [1]
            </a>{" "}
            <a className="underline" href="/refund-policy" target="_blank" rel="noopener">
              [2]
            </a>
          </span>
        </label>
      )}
      <button className="btn btn-primary w-full" disabled={busy} aria-busy={busy}>
        {busy ? "…" : label}
      </button>
      {failed && (
        <p role="alert" className="text-sm text-amber-300">
          {error}
        </p>
      )}
    </form>
  );
}
