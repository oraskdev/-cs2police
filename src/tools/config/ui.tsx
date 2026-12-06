"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CodeOut, track } from "@/components/client-ui";

/** Fires `tool_complete` at most once every 15 s per mounted tool (copy / download actions). */
export function useComplete(slug: string): () => void {
  const last = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - last.current < 15000) return;
    last.current = now;
    track("tool_complete", slug);
  }, [slug]);
}

/**
 * Serialisable tool state persisted in localStorage under `cs2p:<key>`.
 * Hydrates after mount so the server-rendered markup always matches the defaults.
 */
export function usePersistedState<T>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const [state, setState] = useState<T>(initial);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`cs2p:${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) setState({ ...initial, ...(parsed as Partial<T>) });
      }
    } catch {}
    loaded.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!loaded.current) return;
    try { localStorage.setItem(`cs2p:${key}`, JSON.stringify(state)); } catch {}
  }, [key, state]);
  const reset = useCallback(() => setState(initial), [initial]);
  return [state, setState, reset];
}

export function downloadText(filename: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Code output with copy (and optional download) that reports completion once. */
export function Out({ slug, label, value, rows, filename, children }: { slug: string; label: string; value: string; rows?: number; filename?: string; children?: ReactNode }) {
  const done = useComplete(slug);
  return (
    <div className="min-w-0" onClickCapture={(e) => { if ((e.target as HTMLElement).closest("button")) done(); }} onCopy={done}>
      <CodeOut label={label} value={value} rows={rows} />
      {(filename || children) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {filename && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => downloadText(filename, value)}>
              Download {filename}
            </button>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

export function Slider({ id, label, value, min, max, step, onChange, hint, unit }: { id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; hint?: string; unit?: string }) {
  const set = (raw: string) => {
    const n = Number(raw);
    if (raw !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-3">
        <label className="label !mb-1" htmlFor={id}>{label}</label>
        <span className="flex items-center gap-1">
          <input aria-label={`${label} value`} className="input mono !min-h-9 !w-20 !px-2 !py-1 text-right text-sm" type="number" inputMode="decimal" value={value} min={min} max={max} step={step} onChange={(e) => set(e.target.value)} />
          {unit && <span className="text-xs text-dim">{unit}</span>}
        </span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} aria-describedby={hint ? `${id}-h` : undefined} />
      {hint && <p id={`${id}-h`} className="hint !mt-0">{hint}</p>}
    </div>
  );
}

export function Toggle({ id, label, checked, onChange, hint, badge }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; badge?: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line bg-ink-2/60 px-3 py-2 transition-colors hover:border-line-2">
        <input id={id} type="checkbox" className="shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby={hint ? `${id}-h` : undefined} />
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-silver">{label}</span>
        {badge}
      </label>
      {hint && <p id={`${id}-h`} className="hint">{hint}</p>}
    </div>
  );
}

export function Choice<T extends string | number>({ id, label, value, options, onChange, hint }: { id: string; label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; hint?: string }) {
  const numeric = typeof value === "number";
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="select" value={String(value)} onChange={(e) => onChange((numeric ? Number(e.target.value) : e.target.value) as T)} aria-describedby={hint ? `${id}-h` : undefined}>
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
      {hint && <p id={`${id}-h`} className="hint">{hint}</p>}
    </div>
  );
}

/** Row of mutually exclusive buttons (presets, tabs). */
export function Pills<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`btn btn-sm ${value === o.value ? "btn-primary" : "btn-ghost"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, eyebrow, children, aside }: { title: string; eyebrow?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-2">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h3 className="text-base font-semibold text-silver">{title}</h3>
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Framed stage for SVG previews: clipped corner, hairline and corner ticks. */
export function Stage({ children, caption, className = "" }: { children: ReactNode; caption?: ReactNode; className?: string }) {
  return (
    <figure className={`min-w-0 ${className}`}>
      <div className="cut relative overflow-hidden border border-line-2 bg-ink">
        <span aria-hidden className="pointer-events-none absolute left-2 top-2 h-3 w-3 border-l-2 border-t-2 border-blue/70" />
        <span aria-hidden className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-blue/70" />
        {children}
      </div>
      {caption && <figcaption className="hint">{caption}</figcaption>}
    </figure>
  );
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <p className={`rounded-lg border px-3 py-2 text-sm leading-relaxed ${tone === "warn" ? "border-warn/40 bg-warn/5 text-silver" : "border-line bg-ink-2/60 text-mute"}`}>
      {tone === "warn" && <span className="mr-2 font-semibold text-warn">Note</span>}
      {children}
    </p>
  );
}
