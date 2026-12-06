"use client";
import { useState } from "react";

/** Shows a visitor exactly what to type: their Steam link with the shortcut host swapped in. Runs in the browser only. */
export function ShortcutDemo({ host, prefix }: { host: string; prefix: string | null }) {
  const [v, setV] = useState("");
  const [copied, setCopied] = useState(false);
  const m = /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(profiles\/\d{17}|id\/[A-Za-z0-9_-]{2,64})\/?(?:[?#].*)?$/i.exec(v.trim());
  const out = m ? `https://${host}/${m[1]}` : null;
  return (
    <div className="panel p-5">
      <label htmlFor="sc-in" className="label">Try it: paste any Steam profile link</label>
      <input id="sc-in" className="input mono" value={v} onChange={(e) => { setV(e.target.value); setCopied(false); }} placeholder="https://steamcommunity.com/id/example" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={200} aria-describedby="sc-out" />
      <div id="sc-out" className="mt-3 min-h-16" aria-live="polite">
        {out ? (
          <>
            <p className="text-sm text-dim">Open this instead:</p>
            <p className="mono mt-1 break-all text-lg text-silver">https://{prefix ? <><mark className="rounded bg-[rgba(66,141,255,.25)] px-0.5 text-silver">{prefix}</mark>{host.slice(prefix.length)}</> : <mark className="rounded bg-[rgba(66,141,255,.25)] px-0.5 text-silver">{host}</mark>}/{m![1]}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a className="btn btn-primary btn-sm" href={out} rel="nofollow">Open report</a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(out); setCopied(true); } catch {} }}>{copied ? "Copied" : "Copy link"}</button>
            </div>
          </>
        ) : <p className="text-sm text-dim">{v.trim() ? "That is not a steamcommunity.com profile link. It should look like steamcommunity.com/id/name or steamcommunity.com/profiles/7656…" : "The link is rewritten here in your browser; nothing is sent anywhere until you open it."}</p>}
      </div>
    </div>
  );
}
