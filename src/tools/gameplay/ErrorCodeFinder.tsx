"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CopyButton } from "@/components/client-ui";
import { ERRORS, ERRORS_VERIFIED_ON, ERROR_CATEGORIES, SRC, type ErrorCategory } from "./errors.data";
import { entryText, searchErrors } from "./errors.logic";
import { SourceLink, Verified, useCompleteOnce } from "./ui";

const SLUG = "cs2-error-code-finder";

export default function ErrorCodeFinder() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<ErrorCategory | "all">("all");
  const complete = useCompleteOnce(SLUG);
  const results = useMemo(() => searchErrors(q, cat), [q, cat]);

  useEffect(() => {
    if (q.trim().length < 3 || results.length === 0) return;
    const t = setTimeout(complete, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, results.length]);

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <div className="min-w-0">
          <label className="label" htmlFor="err-q">Error message or keywords</label>
          <input id="err-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="VAC was unable to verify your game session" autoComplete="off" spellCheck={false} maxLength={300} aria-describedby="err-count" />
        </div>
        <div>
          <label className="label" htmlFor="err-cat">Category</label>
          <select id="err-cat" className="select" value={cat} onChange={(e) => setCat(e.target.value as ErrorCategory | "all")}>
            <option value="all">All categories</option>
            {ERROR_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </div>
      </div>
      <p id="err-count" className="mt-3 text-sm text-mute" role="status" aria-live="polite">
        {results.length === 0 ? "No matching message in our list." : `${results.length} of ${ERRORS.length} messages${q.trim() ? " match" : ""}.`}
      </p>
      {results.length === 0 && (
        <div className="mt-2 rounded-xl border border-line bg-ink-2 p-4 text-sm text-mute">
          <p>We only list messages we could confirm in the game’s own text files, so yours may simply not be covered. Safe first steps for almost any CS2 problem:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Restart the game, then restart Steam completely.</li>
            <li>Verify the integrity of the game files (<SourceLink {...SRC.verify} />).</li>
            <li>Check whether Steam or the Counter-Strike services are having problems on our <Link className="text-blue-2 underline underline-offset-2" href="/status">status page</Link>.</li>
            <li>Contact Steam Support with the exact wording (<SourceLink {...SRC.help} />).</li>
          </ol>
        </div>
      )}

      <ul className="mt-4 grid gap-3">
        {results.map((e) => (
          <li key={e.id}>
            <details className="group rounded-xl border border-line bg-ink-2" onToggle={(ev) => (ev.currentTarget as HTMLDetailsElement).open && complete()}>
              <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-2 p-4 [&::-webkit-details-marker]:hidden">
                <span className="badge badge-blue">{ERROR_CATEGORIES.find((c) => c.id === e.category)?.label}</span>
                <span className="min-w-0 flex-1 basis-56 break-words font-semibold text-silver">{e.message}</span>
                <span className="text-sm text-blue-2 group-open:hidden">Show fix</span>
                <span className="hidden text-sm text-blue-2 group-open:inline">Hide</span>
              </summary>
              <div className="border-t border-line p-4 text-sm">
                <p className="text-silver">{e.meaning}</p>
                <h3 className="mb-1 mt-4 text-sm font-semibold text-mute">Likely causes</h3>
                <ul className="list-disc space-y-1 pl-5 text-mute">{e.causes.map((c) => <li key={c}>{c}</li>)}</ul>
                <h3 className="mb-1 mt-4 text-sm font-semibold text-mute">What to try, in order</h3>
                <ol className="list-decimal space-y-1.5 pl-5 text-silver">{e.fixes.map((f) => <li key={f}>{f}</li>)}</ol>
                {e.official && <p className="mt-4 text-mute">Official reference: <SourceLink {...e.official} /></p>}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="mono break-all text-xs text-dim">{e.key === "release-notes" ? "Source: Valve release notes" : `Game text key: ${e.key}`}</span>
                  <CopyButton value={entryText(e)} label="Copy steps" />
                </div>
              </div>
            </details>
          </li>
        ))}
      </ul>

      <p className="hint mt-4">Several fixes start with checking Valve’s services: see the <Link className="text-blue-2 underline underline-offset-2" href="/status">CS2 and Steam status page</Link>.</p>
      <Verified date={ERRORS_VERIFIED_ON}>
        Message wording copied from the <SourceLink {...SRC.loc} />. We do not list numeric Steam error codes because we could not confirm them against an official source. Steps never ask you to edit the registry or to disable anti-cheat or security software.
      </Verified>
    </div>
  );
}
