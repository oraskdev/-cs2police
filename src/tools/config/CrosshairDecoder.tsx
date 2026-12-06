"use client";
import { useMemo, useState } from "react";
import CrosshairPreview from "./CrosshairPreview";
import { crosshairCommands, decodeShareCode, describeCrosshair, encodeShareCode, legacyV1Commands, type CrosshairFormat } from "./crosshair.logic";
import { Note, Out } from "./ui";

const SLUG = "cs2-crosshair-code-decoder";
const FORMAT_LABEL: Record<CrosshairFormat, string> = {
  "cs2-v1": "Current CS2 format (30 Sep 2026 onwards)",
  "legacy-v4": "Legacy CSGO- container, version 4 (23 Sep 2026)",
  "legacy-v3": "Legacy CSGO- container, version 3 (22 Sep 2026)",
  "legacy-v1": "CS:GO-era code (before the September 2026 crosshair rework)",
};
const EXAMPLE = "CSvbPubOq37zTGqtsPTP5QTrp5CB4xFXiKRLfzJsm49ZRe";

export default function CrosshairDecoder() {
  const [input, setInput] = useState("");
  const r = useMemo(() => (input.trim() ? decodeShareCode(input) : null), [input]);
  const openInGenerator = () => {
    if (!r || !r.ok || r.format === "legacy-v1") return;
    try { localStorage.setItem("cs2p:crosshair", JSON.stringify(r.crosshair)); } catch {}
    window.location.assign("/cs2-crosshair-generator");
  };
  return (
    <div className="min-w-0">
      <label className="label" htmlFor="xd-in">Crosshair share code</label>
      <input id="xd-in" className="input mono text-sm" value={input} onChange={(e) => setInput(e.target.value)} placeholder="CS… or CSGO-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX" autoComplete="off" spellCheck={false} maxLength={80} aria-describedby="xd-msg" aria-invalid={r ? !r.ok : undefined} />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p id="xd-msg" role={r && !r.ok ? "alert" : undefined} className={`min-w-0 flex-1 text-sm ${r && !r.ok ? "text-danger" : "text-dim"}`}>
          {r && !r.ok ? r.error : "Decoded in your browser. The checksum is verified before anything is shown."}
        </p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setInput(EXAMPLE)}>Try an example</button>
      </div>

      {r?.ok && (
        <div className="mt-6 space-y-6" aria-live="polite">
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-blue">{FORMAT_LABEL[r.format]}</span>
            <span className={`badge ${r.importableInGame ? "badge-ok" : "badge-warn"}`}>{r.importableInGame ? "Checksum valid · importable in CS2" : "Checksum valid · not importable in CS2 today"}</span>
          </div>

          {r.format === "legacy-v1" ? (
            <>
              <Note tone="warn">
                This code stores CS:GO-era values. Size, thickness and gap used a resolution-dependent scale that CS2 replaced with pixel units in September 2026, so there is no exact conversion and no faithful preview. The values below are what the code contains, shown under their CS:GO variable names for reference only: most of those variables no longer exist in CS2, so they are not offered as commands to copy.
              </Note>
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Decoded CS:GO-era crosshair values</caption>
                  <thead><tr><th scope="col">CS:GO variable (not for CS2)</th><th scope="col">Stored value</th></tr></thead>
                  <tbody>
                    {legacyV1Commands(r.legacy).map((l) => { const [k, ...v] = l.split(" "); return <tr key={k}><td className="mono break-all">{k}</td><td className="mono">{v.join(" ")}</td></tr>; })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="min-w-0 space-y-4">
                <CrosshairPreview crosshair={r.crosshair} />
                {!r.importableInGame && (
                  <Note tone="warn">CS2 stopped accepting CSGO- crosshair codes on 30 September 2026. The settings convert losslessly; outline colour and scope dot settings, which the old code could not store, are set to their defaults. Use the re-encoded code below.</Note>
                )}
                <Out slug={SLUG} label={r.importableInGame ? "Share code (verified)" : "Re-encoded in the current CS2 format"} value={encodeShareCode(r.crosshair)} rows={2}>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={openInGenerator}>Edit in the generator</button>
                </Out>
                <Out slug={SLUG} label="Equivalent console commands" value={crosshairCommands(r.crosshair).join("\n")} rows={10} filename="crosshair.cfg" />
              </div>
              <div className="table-wrap self-start">
                <table className="table">
                  <caption className="sr-only">Decoded crosshair settings</caption>
                  <thead><tr><th scope="col">Setting</th><th scope="col">Value</th><th scope="col">Console variable</th></tr></thead>
                  <tbody>
                    {describeCrosshair(r.crosshair).map((row) => (
                      <tr key={row.label}><td>{row.label}</td><td className="mono font-semibold text-silver">{row.value}</td><td className="mono break-all text-xs text-dim">{row.cvar}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
