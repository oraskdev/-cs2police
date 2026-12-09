"use client";
import { validateResult, type TrainingInput, type TrainingRecord } from "@/lib/training/kinds";
import type { AchievementKey } from "@/lib/training/achievements";

/** Browser-side training history for everyone (the only history for signed-out visitors). */
export const LOCAL_KEY = "cs2p:training-history";
export const LOCAL_LIMIT = 1000;
export const LOCAL_GOAL_KEY = "cs2p:training-goal";
export const LOCAL_DIFFICULTY_KEY = "cs2p:training-difficulty";

export function parseLocal(raw: string | null): TrainingRecord[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw) as { records?: unknown };
    const list = Array.isArray(data?.records) ? data.records : [];
    const out: TrainingRecord[] = [];
    const seen = new Set<string>();
    for (const r of list as Record<string, unknown>[]) {
      if (!r || typeof r.id !== "string" || typeof r.at !== "string" || Number.isNaN(Date.parse(r.at)) || seen.has(r.id)) continue;
      const v = validateResult({ kind: r.kind, score: r.score, durationMs: r.durationMs, detail: r.detail });
      if (!v.ok) continue;
      seen.add(r.id);
      out.push({ ...v.value, id: r.id, at: r.at });
    }
    return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(-LOCAL_LIMIT);
  } catch { return []; }
}

export function readLocal(): TrainingRecord[] {
  try { return parseLocal(localStorage.getItem(LOCAL_KEY)); } catch { return []; }
}

function writeLocal(recs: TrainingRecord[]): boolean {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify({ v: 1, records: recs.slice(-LOCAL_LIMIT) })); return true; } catch { return false; }
}

export function clearLocal(): void {
  try { localStorage.removeItem(LOCAL_KEY); } catch { /* storage unavailable */ }
}

let signedIn: Promise<boolean> | null = null;
/** Whether this browser has a signed-in session (asked once per page load). */
export function isSignedIn(): Promise<boolean> {
  signedIn ??= fetch("/api/me", { credentials: "same-origin", cache: "no-store" })
    .then((r) => (r.ok ? r.json() : { user: null }))
    .then((d: { user: unknown }) => !!d.user)
    .catch(() => false);
  return signedIn;
}

export type RecordOutcome = {
  savedLocally: boolean;
  account: "saved" | "signed-out" | "rejected" | "error";
  message?: string;
  newAchievements: AchievementKey[];
};

/**
 * Store a finished drill: always in this browser, and in the account when signed in. Results the server
 * would refuse as implausible are not stored anywhere.
 */
export async function recordTraining(input: TrainingInput): Promise<RecordOutcome> {
  const v = validateResult(input);
  if (!v.ok) return { savedLocally: false, account: "rejected", message: v.reason, newAchievements: [] };
  const rec: TrainingRecord = { ...v.value, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, at: new Date().toISOString() };
  const savedLocally = writeLocal([...readLocal(), rec]);
  try { window.dispatchEvent(new CustomEvent("cs2p:training-recorded")); } catch { /* non-browser */ }
  if (!(await isSignedIn())) return { savedLocally, account: "signed-out", newAchievements: [] };
  try {
    const r = await fetch("/api/training/results", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v.value) });
    const data = (await r.json().catch(() => ({}))) as { error?: string; newAchievements?: AchievementKey[] };
    if (r.ok) return { savedLocally, account: "saved", newAchievements: data.newAchievements ?? [] };
    return { savedLocally, account: r.status === 422 ? "rejected" : "error", message: data.error, newAchievements: [] };
  } catch {
    return { savedLocally, account: "error", newAchievements: [] };
  }
}
