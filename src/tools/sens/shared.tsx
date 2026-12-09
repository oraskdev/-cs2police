"use client";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { track } from "@/components/client-ui";

/** Shared, remembered inputs for the sens tools (DPI, sensitivities). localStorage only, never sent anywhere. */
const KEY = "cs2p:sens";
export type Num = number | "";
type Store = Record<string, Num>;

const EMPTY: Store = {};
let state: Store | null = null;
const listeners = new Set<() => void>();

function load(): Store {
  if (state) return state;
  const out: Store = {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (k.length <= 24 && typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e6) out[k] = v;
      }
    }
  } catch {}
  state = out;
  return out;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

function write(key: string, v: Num) {
  state = { ...load(), [key]: v };
  try {
    const keep: Record<string, number> = {};
    for (const [k, val] of Object.entries(state)) if (typeof val === "number" && Number.isFinite(val) && val > 0) keep[k] = val;
    window.localStorage.setItem(KEY, JSON.stringify(keep));
  } catch {}
  listeners.forEach((l) => l());
}

/** A remembered numeric input. Renders `fallback` on the server and until the stored value is read. */
export function useSensValue(key: string, fallback: Num): [Num, (v: Num) => void] {
  const s = useSyncExternalStore(subscribe, load, () => EMPTY);
  const value = key in s ? s[key] : fallback;
  const set = useCallback((v: Num) => write(key, v), [key]);
  return [value, set];
}

/** Coerce an input value to a number (NaN when empty) for the logic functions. */
export const n = (v: Num): number => (v === "" ? NaN : v);

/**
 * Debounced completion tracking. Spread the returned props on the tool wrapper: any input or click
 * inside it schedules one `tool_complete` event, sent only if a valid result is on screen.
 */
export function useComplete(slug: string, hasResult: boolean) {
  const ok = useRef(hasResult);
  const sent = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { ok.current = hasResult; }, [hasResult]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return useMemo(() => {
    const touch = () => {
      if (sent.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (ok.current && !sent.current) { sent.current = true; track("tool_complete", slug); }
      }, 1500);
    };
    return { onInput: touch, onClick: touch };
  }, [slug]);
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border p-4 ${accent ? "border-blue bg-ink-2" : "border-line bg-ink-2"}`}>
      <p className="text-xs font-semibold uppercase tracking-wider text-mute">{label}</p>
      <p className={`mono mt-1 break-words text-2xl font-bold ${accent ? "text-blue-2" : "text-silver"}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-dim">{sub}</p>}
    </div>
  );
}

/** Segmented two-or-more-way switch built from real buttons. */
export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`btn btn-sm min-w-0 !whitespace-normal !min-h-[44px] text-start ${value === o.value ? "btn-primary" : "btn-ghost"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chips({ label, values, onPick, format }: { label: string; values: number[]; onPick: (v: number) => void; format?: (v: number) => string }) {
  return (
    <div role="group" aria-label={label} className="mt-2 flex flex-wrap gap-2">
      {values.map((v) => (
        <button key={v} type="button" className="btn btn-ghost btn-sm" onClick={() => onPick(v)}>{format ? format(v) : v}</button>
      ))}
    </div>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return <p role="alert" className="mt-4 text-sm text-danger">{children}</p>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-sm leading-relaxed text-dim">{children}</p>;
}
