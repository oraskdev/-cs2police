"use client";
import { useEffect, useRef, type ReactNode } from "react";

const SOURCE = "cs2police-widget";

/**
 * Client behaviour of an embedded tool:
 * 1. Links never navigate the frame itself (our pages refuse to be framed): they open in a new tab.
 * 2. Optional auto-resize for hosts that use /widget.js. The frame announces that it is ready, waits for a
 *    "hello" from its direct parent window, and from then on reports its content height to that origin only.
 *    Messages from any other window or with any other shape are ignored. Nothing but a height is ever sent.
 */
export function EmbedClient({ widgetId, children }: { widgetId: string | null; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute("href") ?? "";
      if (href.startsWith("#") || a.hasAttribute("download")) return;
      a.target = "_blank";
      if (!/\bnoopener\b/.test(a.rel)) a.rel = `${a.rel} noopener`.trim();
    };
    // Capture phase: runs before the framework's own link handling, which leaves target=_blank links alone.
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); document.removeEventListener("auxclick", onClick, true); };
  }, []);

  useEffect(() => {
    if (window.parent === window) return; // opened directly, not framed
    let parentOrigin: string | null = null;
    let last = 0;
    const post = () => {
      const el = root.current;
      if (!el || !parentOrigin) return;
      const height = Math.ceil(el.getBoundingClientRect().height) + 24; // + the 12px padding above and below
      if (height === last) return;
      last = height;
      window.parent.postMessage({ source: SOURCE, type: "resize", height, id: widgetId }, parentOrigin);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window.parent) return;
      if (!/^https?:\/\//.test(e.origin)) return;
      const ancestors = (location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
      if (ancestors && ancestors.length > 0 && ancestors[0] !== e.origin) return;
      const d = e.data as { source?: unknown; type?: unknown } | null;
      if (!d || typeof d !== "object" || d.source !== SOURCE || d.type !== "hello") return;
      parentOrigin = e.origin;
      last = 0;
      post();
    };
    window.addEventListener("message", onMessage);
    const ro = typeof ResizeObserver !== "undefined" && root.current ? new ResizeObserver(post) : null;
    if (ro && root.current) ro.observe(root.current);
    // Carries no data. The loader script answers with "hello"; a page without the script simply ignores it.
    window.parent.postMessage({ source: SOURCE, type: "ready" }, "*");
    return () => { window.removeEventListener("message", onMessage); ro?.disconnect(); };
  }, [widgetId]);

  return <div ref={root} className="min-w-0">{children}</div>;
}
