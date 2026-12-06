"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the server page every `seconds` while an order is still pending. Pauses while the tab is hidden. */
export function OrderRefresh({ seconds = 20 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      setAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, seconds * 1000);
    return () => window.clearInterval(id);
  }, [router, seconds]);
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-dim">
      <span>This page checks for updates every {seconds} seconds{at ? ` · last checked ${at}` : ""}.</span>
      <button type="button" className="inline-flex min-h-9 items-center underline underline-offset-2 hover:text-blue-2" onClick={() => router.refresh()}>Check now</button>
    </p>
  );
}
