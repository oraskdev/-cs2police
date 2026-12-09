"use client";
import { useSyncExternalStore, type ReactNode } from "react";

const KEY = "cs2p:briefing-hidden";
const SUBJECTS = [["updates", "Official updates"], ["fixtures", "Pro matches"], ["results", "Results"], ["training", "Training"], ["tools", "New tools"], ["prices", "Skin prices"]] as const;
const listeners = new Set<() => void>();
const read = (): string => { try { return localStorage.getItem(KEY) ?? "[]"; } catch { return "[]"; } };
const hidden = (raw: string): string[] => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } };
function useHidden(): string[] {
  const raw = useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, read, () => "[]");
  return hidden(raw);
}
function toggle(id: string) {
  const h = hidden(read());
  try { localStorage.setItem(KEY, JSON.stringify(h.includes(id) ? h.filter((x) => x !== id) : [...h, id])); } catch {}
  for (const l of listeners) l();
}

export function BriefingSubjects() {
  const h = useHidden();
  return (
    <fieldset className="mt-6 flex flex-wrap gap-3 text-sm">
      <legend className="sr-only">Subjects to show</legend>
      {SUBJECTS.map(([id, label]) => <label key={id} className="flex items-center gap-1.5"><input type="checkbox" checked={!h.includes(id)} onChange={() => toggle(id)} />{label}</label>)}
    </fieldset>
  );
}

export function BriefingSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const h = useHidden();
  if (h.includes(id)) return null;
  return <section className="panel p-4" aria-labelledby={`b-${id}`}><h2 id={`b-${id}`} className="text-lg font-bold">{title}</h2><div className="mt-3 text-sm text-[#cdd8ea]">{children}</div></section>;
}
