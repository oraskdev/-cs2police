/** Config diff logic: parse two cfg / vcfg texts and compare cvars, binds and aliases. Pure. */

export type ParsedConfig = {
  cvars: Map<string, string>;
  binds: Map<string, string>;
  aliases: Map<string, string>;
  /** Commands without arguments (e.g. host_writeconfig) and exec lines. */
  commands: Set<string>;
  /** Lines that could not be understood. */
  skipped: number;
};

/** Split one line into commands on semicolons that are outside quotes, dropping // comments. */
export function splitCommands(line: string): string[] {
  const out: string[] = [];
  let cur = "", inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    if (!inQ && ch === "/" && line[i + 1] === "/") break;
    if (!inQ && ch === ";") { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/** Tokenise respecting double quotes. Quotes are removed. */
export function tokenize(cmd: string): string[] {
  const tokens: string[] = [];
  const re = /"([^"]*)"?|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(cmd))) tokens.push(m[1] !== undefined ? m[1] : m[2]);
  return tokens;
}

/** "1.0" and "1" are the same value; so are 'TRUE' and 'true'. Whitespace inside bind strings is collapsed. */
export function normalizeValue(v: string): string {
  const t = v.trim().replace(/\s+/g, " ");
  if (/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return String(Number(t));
  return t;
}

function normalizeBindCommand(v: string): string {
  return v.split(";").map((p) => p.trim().replace(/\s+/g, " ")).filter(Boolean).join("; ");
}

export function parseConfig(text: string): ParsedConfig {
  const cfg: ParsedConfig = { cvars: new Map(), binds: new Map(), aliases: new Map(), commands: new Set(), skipped: 0 };
  let block = ""; // name of the current KeyValues block in .vcfg files
  let pendingBlock = "";
  for (const raw of text.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    // KeyValues structure (cs2_user_convars / user_keys .vcfg files)
    if (trimmed === "{") { block = pendingBlock || block; continue; }
    if (trimmed === "}") { block = ""; pendingBlock = ""; continue; }
    if (trimmed.startsWith('"')) {
      const t = tokenize(trimmed.replace(/\/\/.*$/, ""));
      if (t.length === 1) { pendingBlock = t[0].toLowerCase(); continue; }
      if (t.length === 2) {
        if (block === "bindings") cfg.binds.set(t[0].toLowerCase(), normalizeBindCommand(t[1]));
        else if (block === "analogbindings") cfg.binds.set(`analog:${t[0].toLowerCase()}`, normalizeBindCommand(t[1]));
        else cfg.cvars.set(t[0].toLowerCase(), normalizeValue(t[1]));
        continue;
      }
      cfg.skipped++;
      continue;
    }
    for (const cmd of splitCommands(raw)) {
      const t = tokenize(cmd);
      if (t.length === 0) continue;
      const name = t[0].toLowerCase();
      if (name === "bind") {
        if (t.length >= 3) cfg.binds.set(t[1].toLowerCase(), normalizeBindCommand(t.slice(2).join(" ")));
        else cfg.skipped++;
      } else if (name === "unbind") {
        if (t[1]) cfg.binds.delete(t[1].toLowerCase());
      } else if (name === "unbindall") {
        cfg.binds.clear();
      } else if (name === "alias") {
        if (t.length >= 3) cfg.aliases.set(t[1].toLowerCase(), normalizeBindCommand(t.slice(2).join(" ")));
        else cfg.skipped++;
      } else if (name === "echo") {
        continue;
      } else if (name === "exec" || name === "execifexists") {
        cfg.commands.add(`${name} ${t.slice(1).join(" ")}`.trim());
      } else if (!/^[+\-]?[a-z_][\w.]*$/i.test(t[0])) {
        cfg.skipped++;
      } else if (t.length === 1) {
        cfg.commands.add(name);
      } else {
        cfg.cvars.set(name, normalizeValue(t.slice(1).join(" ")));
      }
    }
  }
  return cfg;
}

export type DiffStatus = "added" | "removed" | "changed" | "same";
export type DiffRow = { kind: "cvar" | "bind" | "alias" | "command"; key: string; a: string | null; b: string | null; status: DiffStatus };
export type DiffResult = { rows: DiffRow[]; counts: Record<DiffStatus, number>; skippedA: number; skippedB: number };

function diffMaps(kind: DiffRow["kind"], a: Map<string, string>, b: Map<string, string>, rows: DiffRow[]) {
  const keys = [...new Set([...a.keys(), ...b.keys()])].sort();
  for (const key of keys) {
    const va = a.get(key) ?? null, vb = b.get(key) ?? null;
    const status: DiffStatus = va === null ? "added" : vb === null ? "removed" : va === vb ? "same" : "changed";
    rows.push({ kind, key, a: va, b: vb, status });
  }
}

/** A = original, B = new. "added" exists only in B, "removed" only in A. */
export function diffConfigs(textA: string, textB: string): DiffResult {
  const a = parseConfig(textA), b = parseConfig(textB);
  const rows: DiffRow[] = [];
  diffMaps("cvar", a.cvars, b.cvars, rows);
  diffMaps("bind", a.binds, b.binds, rows);
  diffMaps("alias", a.aliases, b.aliases, rows);
  for (const c of [...new Set([...a.commands, ...b.commands])].sort()) {
    const inA = a.commands.has(c), inB = b.commands.has(c);
    rows.push({ kind: "command", key: c, a: inA ? "present" : null, b: inB ? "present" : null, status: inA && inB ? "same" : inA ? "removed" : "added" });
  }
  const counts: Record<DiffStatus, number> = { added: 0, removed: 0, changed: 0, same: 0 };
  for (const r of rows) counts[r.status]++;
  return { rows, counts, skippedA: a.skipped, skippedB: b.skipped };
}

/** Commands that turn config A into config B (cvars, binds and aliases only). */
export function patchCommands(result: DiffResult): string[] {
  const out: string[] = [];
  for (const r of result.rows) {
    if (r.status === "same" || r.kind === "command") continue;
    const q = (v: string) => (/[\s;]/.test(v) || v === "" ? `"${v}"` : v);
    if (r.kind === "cvar" && r.b !== null) out.push(`${r.key} ${q(r.b)}`);
    if (r.kind === "bind") out.push(r.b !== null ? `bind "${r.key}" "${r.b}"` : `unbind "${r.key}"`);
    if (r.kind === "alias" && r.b !== null) out.push(`alias "${r.key}" "${r.b}"`);
  }
  return out;
}
