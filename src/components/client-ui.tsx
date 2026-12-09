"use client";
import { useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";

export function CopyButton({ value, label, className = "" }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const t = useT();
  return (
    <button
      type="button"
      className={`btn btn-ghost btn-sm ${className}`}
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1600); } catch {}
      }}
    >
      <span aria-live="polite">{done ? t("common.copied", "Copied") : label ?? t("common.copy", "Copy")}</span>
    </button>
  );
}

/** Output block with copy button, used by config generators. */
export function CodeOut({ value, label = "Output", rows }: { value: string; label?: string; rows?: number }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="label !mb-0">{label}</span>
        <CopyButton value={value} />
      </div>
      <textarea readOnly aria-label={label} value={value} rows={rows ?? Math.min(14, Math.max(2, value.split("\n").length))} className="textarea mono text-sm" spellCheck={false} />
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function NumberField({ id, label, value, onChange, min, max, step, hint, suffix }: { id: string; label: string; value: number | ""; onChange: (v: number | "") => void; min?: number; max?: number; step?: number; hint?: string; suffix?: string }) {
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="relative">
        <input id={id} className="input mono" type="number" inputMode="decimal" value={value} min={min} max={max} step={step ?? "any"} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
        {suffix && <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-sm text-dim">{suffix}</span>}
      </div>
    </Field>
  );
}

export function ResultRow({ label, value, copy }: { label: string; value: ReactNode; copy?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-0">
      <span className="text-sm text-mute">{label}</span>
      <span className="flex items-center gap-2">
        <span className="mono text-end font-semibold text-silver break-all">{value}</span>
        {copy !== undefined && <CopyButton value={copy} />}
      </span>
    </div>
  );
}

/** Fire-and-forget tool usage event (cookieless, aggregate only). */
export function track(name: string, tool?: string, props?: Record<string, string | number | boolean>) {
  try {
    const body = JSON.stringify({ name, tool, props });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/t/event", new Blob([body], { type: "application/json" }));
    else void fetch("/api/t/event", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  } catch {}
}
