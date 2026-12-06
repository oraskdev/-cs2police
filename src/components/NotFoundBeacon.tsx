"use client";
import { useEffect } from "react";

/** Reports the missing path (path only) so broken links show up in the admin 404 report. */
export function NotFoundBeacon() {
  useEffect(() => {
    try { navigator.sendBeacon?.("/api/t/nf", new Blob([JSON.stringify({ path: location.pathname, ref: document.referrer })], { type: "application/json" })); } catch {}
  }, []);
  return null;
}
