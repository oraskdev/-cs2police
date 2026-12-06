/**
 * Shared, pure helpers for the config tool group: number formatting, cfg line building and
 * the cvar range tables every generator clamps against.
 *
 * Ranges and defaults are taken from the SteamDatabase GameTracking-CS2 convar dump
 * (DumpSource2/convars.txt, reviewed 2026-12-06). Do not add a cvar here without checking it there.
 */

export type CvarSpec = {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  def: number;
  help: string;
};

export function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(Math.max(v, min), max);
}

/** Snap to a step grid anchored at min, then clamp. Avoids 0.30000000000000004 artefacts. */
export function snap(v: number, spec: Pick<CvarSpec, "min" | "max" | "step">): number {
  const c = clamp(v, spec.min, spec.max);
  const n = Math.round((c - spec.min) / spec.step) * spec.step + spec.min;
  return clamp(Number(n.toFixed(6)), spec.min, spec.max);
}

/** Console-friendly number: at most `dp` decimals, no trailing zeros, never "-0". */
export function fmtNum(v: number, dp = 4): string {
  if (!Number.isFinite(v)) return "0";
  const s = v.toFixed(dp).replace(/\.?0+$/, "");
  return s === "-0" || s === "" ? "0" : s;
}

/** Values with spaces, semicolons or nothing at all must be quoted in a cfg. */
export function quoteIfNeeded(value: string): string {
  return value === "" || /[\s;"]/.test(value) ? `"${value.replace(/"/g, "'")}"` : value;
}

export function cvarLine(name: string, value: number | string | boolean): string {
  const v = typeof value === "boolean" ? (value ? "1" : "0") : typeof value === "number" ? fmtNum(value) : quoteIfNeeded(value);
  return `${name} ${v}`;
}

export function bindLine(key: string, command: string): string {
  return `bind "${key}" "${command.replace(/"/g, "'")}"`;
}

export type CfgSection = { title: string; note?: string; lines: string[] };

/** Renders sections as a commented .cfg. Empty sections are dropped. */
export function renderCfg(header: string[], sections: CfgSection[], footer: string[] = []): string {
  const out: string[] = header.map((h) => (h ? `// ${h}` : "//"));
  for (const s of sections) {
    if (s.lines.length === 0) continue;
    out.push("", `// ---- ${s.title} ----`);
    if (s.note) out.push(`// ${s.note}`);
    out.push(...s.lines);
  }
  if (footer.length) out.push("", ...footer);
  return out.join("\n") + "\n";
}

/**
 * Only lines that look like console input survive a paste into a generated file:
 * comments, blank lines and anything containing characters a cfg never needs are removed.
 */
export function sanitizePastedCommands(text: string, maxLines = 80): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\r\n;]+/)) {
    const l = raw.replace(/\/\/.*$/, "").trim();
    if (!l) continue;
    if (!/^[+\-]?[A-Za-z_][\w.]*(\s+("[^"\n]*"|[^\s"]+))*$/.test(l)) continue;
    out.push(l);
    if (out.length >= maxLines) break;
  }
  return out;
}
