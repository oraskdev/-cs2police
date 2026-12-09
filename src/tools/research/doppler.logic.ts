import type { DopplerDataset, DopplerEntry } from "./shared";

export type PhaseInfo = { paintIndex: number; finish: DopplerEntry["finish"]; phase: string; paintKit: string; entries: DopplerEntry[] };

/**
 * Accepts a bare number or the paint index line copied from an inspect tool or a trading site,
 * e.g. "418", "Paint index: 418", "paintindex 418", "paint_index=418", "Pattern template 661 / paint 418" (last number after "paint").
 */
export function parsePaintIndex(input: string): number | null {
  const s = input.trim();
  if (!s) return null;
  const labelled = /paint[\s_-]*(?:index|kit|idx)?\s*[:=#]?\s*(\d{1,5})\b/i.exec(s);
  const bare = /^\s*#?(\d{1,5})\s*$/.exec(s);
  const m = labelled ?? bare;
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function phaseByIndex(d: DopplerDataset, paintIndex: number): PhaseInfo | null {
  const entries = d.entries.filter((e) => e.paintIndex === paintIndex);
  if (!entries.length) return null;
  return { paintIndex, finish: entries[0].finish, phase: entries[0].phase, paintKit: entries[0].paintKit, entries };
}

export function weaponsWith(d: DopplerDataset): { weapon: string; finishes: DopplerEntry["finish"][] }[] {
  const m = new Map<string, Set<DopplerEntry["finish"]>>();
  for (const e of d.entries) { const s = m.get(e.weapon) ?? new Set(); s.add(e.finish); m.set(e.weapon, s); }
  return [...m.entries()].map(([weapon, f]) => ({ weapon, finishes: [...f].sort() })).sort((a, b) => a.weapon.localeCompare(b.weapon));
}

const PHASE_ORDER = ["Phase 1", "Phase 2", "Phase 3", "Phase 4", "Ruby", "Sapphire", "Black Pearl", "Emerald"];

/** Every phase that exists for one weapon + finish, in the conventional order (Phase 1–4, then the gems). */
export function phasesFor(d: DopplerDataset, weapon: string, finish: DopplerEntry["finish"]): DopplerEntry[] {
  return d.entries.filter((e) => e.weapon === weapon && e.finish === finish)
    .sort((a, b) => PHASE_ORDER.indexOf(a.phase) - PHASE_ORDER.indexOf(b.phase) || a.paintIndex - b.paintIndex);
}

/** Paint index → phase table (one row per index) for the reference section. */
export function indexTable(d: DopplerDataset): { paintIndex: number; finish: string; phase: string; paintKit: string; weapons: number }[] {
  const m = new Map<number, { paintIndex: number; finish: string; phase: string; paintKit: string; weapons: number }>();
  for (const e of d.entries) {
    const r = m.get(e.paintIndex);
    if (r) r.weapons++;
    else m.set(e.paintIndex, { paintIndex: e.paintIndex, finish: e.finish, phase: e.phase, paintKit: e.paintKit, weapons: 1 });
  }
  return [...m.values()].sort((a, b) => a.paintIndex - b.paintIndex);
}
