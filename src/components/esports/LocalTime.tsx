"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/** False during server render and hydration, true afterwards: the UTC text is replaced only on the client. */
export function useMounted(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}

export function utcText(iso: string, mode: "datetime" | "date" | "time"): string {
  const d = iso.slice(0, 10), t = iso.slice(11, 16);
  return mode === "date" ? d : mode === "time" ? `${t} UTC` : `${d} ${t} UTC`;
}

export function localText(iso: string, mode: "datetime" | "date" | "time"): string {
  const d = new Date(iso);
  if (mode === "date") return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (mode === "time") return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
  return d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
}

/** Server and first paint show UTC; once mounted the viewer's own timezone is used. */
export function LocalTime({ iso, mode = "datetime", className }: { iso: string | null; mode?: "datetime" | "date" | "time"; className?: string }) {
  const mounted = useMounted();
  if (!iso) return <span className={className}>Time to be confirmed</span>;
  return <time dateTime={iso} className={className} title={utcText(iso, "datetime")}>{mounted ? localText(iso, mode) : utcText(iso, mode)}</time>;
}
