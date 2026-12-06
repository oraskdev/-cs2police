"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Cookieless, privacy-respecting pageview beacon + service-worker registration (PWA install). */
export function Beacon() {
  const path = usePathname();
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  useEffect(() => {
    if (!path || navigator.webdriver || path.startsWith("/embed/")) return;
    const q = new URLSearchParams(location.search);
    const body = JSON.stringify({ path, ref: document.referrer || "", us: q.get("utm_source") || "", um: q.get("utm_medium") || "", uc: q.get("utm_campaign") || "", w: window.innerWidth, l: navigator.language || "" });
    const send = () => {
      try {
        if (navigator.sendBeacon) navigator.sendBeacon("/api/t/pv", new Blob([body], { type: "application/json" }));
        else void fetch("/api/t/pv", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
      } catch {}
    };
    const id = window.setTimeout(send, 400);
    return () => window.clearTimeout(id);
  }, [path]);
  return null;
}
