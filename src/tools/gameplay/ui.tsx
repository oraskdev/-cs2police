"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { track } from "@/components/client-ui";

export const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/** Fires tool_complete at most once per page view. */
export function useCompleteOnce(slug: string): () => void {
  const done = useRef(false);
  return () => {
    if (done.current) return;
    done.current = true;
    track("tool_complete", slug);
  };
}

export function downloadText(filename: string, text: string, type = "application/json") {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {}
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function Verified({ date, children }: { date: string; children?: ReactNode }) {
  return (
    <p className="hint mt-4">
      <span className="badge badge-blue mr-2">Verified {date}</span>
      {children}
    </p>
  );
}

export function SourceLink({ label, url }: { label: string; url: string }) {
  return <a className="text-blue-2 underline underline-offset-2 break-words" href={url} target="_blank" rel="noopener noreferrer">{label}</a>;
}

export function SectionTitle({ children, id }: { children: ReactNode; id?: string }) {
  return <h2 id={id} className="mb-3 mt-8 text-lg font-semibold text-silver first:mt-0">{children}</h2>;
}

/** Two-step confirm button for destructive actions (no browser dialogs). */
export function ConfirmButton({ label, confirmLabel, onConfirm, className = "btn btn-danger btn-sm" }: { label: string; confirmLabel: string; onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button type="button" className={className} onClick={() => { if (armed) { setArmed(false); onConfirm(); } else setArmed(true); }}>
      <span aria-live="polite">{armed ? confirmLabel : label}</span>
    </button>
  );
}
