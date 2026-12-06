"use client";
import { useCallback, useRef, useState, type ReactNode } from "react";

export type ApiResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string; code?: string };

async function raw<T>(url: string, init?: RequestInit): Promise<ApiResult<T> & { status: number }> {
  try {
    const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const ct = res.headers.get("content-type") ?? "";
    const j = ct.includes("json") ? await res.json() : {};
    return res.ok ? { ok: true, data: j as T, status: res.status } : { ok: false, error: j.error ?? `Request failed (${res.status})`, code: j.code, status: res.status };
  } catch {
    return { ok: false, error: "Network error", status: 0 };
  }
}

/**
 * Hook for admin mutations. If the server answers `reauth_required`, it shows a TOTP prompt,
 * re-verifies, and retries the original request once.
 */
export function useAdminApi() {
  const [prompt, setPrompt] = useState<null | { resolve: (ok: boolean) => void }>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const call = useCallback(async <T,>(url: string, method = "POST", bodyObj?: unknown): Promise<ApiResult<T>> => {
    const init: RequestInit = { method, body: bodyObj === undefined ? undefined : JSON.stringify(bodyObj) };
    let r = await raw<T>(url, init);
    if (!r.ok && (r.code === "reauth_required" || r.code === "mfa_required")) {
      const ok = await new Promise<boolean>((resolve) => { setCode(""); setErr(null); setPrompt({ resolve }); setTimeout(() => input.current?.focus(), 50); });
      if (!ok) return { ok: false, error: "Cancelled: confirmation code not provided.", code: "cancelled" };
      r = await raw<T>(url, init);
    }
    return r;
  }, []);

  const dialog: ReactNode = prompt ? (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgba(5,9,15,.8)] p-4" role="dialog" aria-modal="true" aria-labelledby="reauth-h">
      <form
        className="panel w-full max-w-sm p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await raw("/api/admin/mfa", { method: "POST", body: JSON.stringify({ code }) });
          if (!r.ok) return setErr(r.error);
          const p = prompt; setPrompt(null); p.resolve(true);
        }}
      >
        <h2 id="reauth-h" className="display text-xl font-bold">Confirm it’s you</h2>
        <p className="mt-1 text-sm text-mute">This is a sensitive action. Enter the 6-digit code from your authenticator app.</p>
        <label htmlFor="reauth-code" className="label mt-4">Authenticator code</label>
        <input ref={input} id="reauth-code" className="input mono text-center text-xl tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
        <div className="mt-4 flex gap-2">
          <button className="btn btn-primary flex-1" disabled={code.length !== 6}>Confirm</button>
          <button type="button" className="btn btn-ghost" onClick={() => { const p = prompt; setPrompt(null); p.resolve(false); }}>Cancel</button>
        </div>
      </form>
    </div>
  ) : null;

  return { call, dialog };
}
