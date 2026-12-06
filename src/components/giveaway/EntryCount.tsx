"use client";
import { useEffect, useState } from "react";

const nf = new Intl.NumberFormat("en-US");
export const ENTRY_CHANGED = "cs2p:giveaway-entry";

/**
 * Real entry count. Starts from the server-rendered number (the page is cached for a minute), refreshes once from
 * /api/giveaway/status, and follows the visitor's own enter / withdraw so the page never contradicts what they just did.
 */
/** `extra`: the owner-reported number of people who joined on social channels; added to the box, which is then labelled "Joined". */
export function EntryCount({ initial, open, extra = 0 }: { initial: number; open: boolean; extra?: number }) {
  const [n, setN] = useState(initial);
  useEffect(() => {
    let on = true;
    fetch("/api/giveaway/status").then((r) => r.json()).then((j) => { if (on && typeof j?.giveaway?.entryCount === "number") setN(j.giveaway.entryCount); }).catch(() => {});
    const onChange = (e: Event) => setN((v) => Math.max(0, v + ((e as CustomEvent<number>).detail ?? 0)));
    window.addEventListener(ENTRY_CHANGED, onChange);
    return () => { on = false; window.removeEventListener(ENTRY_CHANGED, onChange); };
  }, []);
  return n + extra > 0 ? <span className="mono text-3xl font-bold text-silver">{nf.format(n + extra)}{extra > 0 ? "+" : ""}</span> : <span className="text-sm font-semibold text-silver">{open ? "Be the first to enter" : "No entries"}</span>;
}
