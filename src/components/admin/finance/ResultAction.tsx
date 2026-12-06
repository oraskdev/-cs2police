"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminApi } from "../adminFetch";

type Provider = { paymentId: string; status: string; payCurrency: string | null; payAmount: number | null; actuallyPaid: number | null; priceAmount: number | null; priceCurrency: string | null; outcomeAmount: number | null; outcomeCurrency: string | null; updatedAt: string | null };
type Result = { message?: string; outcome?: string; provider?: Provider | null; checks?: Record<string, boolean> | null };

type Props = { label: string; url: string; payload?: Record<string, unknown>; confirm?: string; small?: boolean; tone?: "primary" | "ghost"; disabled?: boolean; disabledReason?: string };

const CHECK_LABEL: Record<string, string> = { order_id: "Order id", price: "USD price", currency: "Pay currency", paid_in_full: "Paid in full" };

/** An admin action whose answer matters (e.g. the provider's live payment state): confirm → (re-auth) → show the server's message. */
export function ResultAction(p: Props) {
  const router = useRouter();
  const { call, dialog } = useAdminApi();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cls = `btn ${p.tone === "primary" ? "btn-primary" : "btn-ghost"} ${p.small ? "btn-sm" : ""}`;

  if (p.disabled) {
    return <span className="inline-flex flex-col gap-1"><button type="button" className={cls} disabled aria-disabled="true" title={p.disabledReason}>{p.label}</button>{p.disabledReason && <span className="text-xs text-dim">{p.disabledReason}</span>}</span>;
  }

  async function send() {
    setBusy(true); setErr(null); setRes(null); setOpen(false);
    const r = await call<Result>(p.url, "POST", p.payload ?? {});
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    setRes(r.data);
    router.refresh();
  }

  const pv = res?.provider;
  return (
    <span className="inline-block max-w-full align-top">
      {dialog}
      <button type="button" className={cls} disabled={busy} aria-expanded={p.confirm ? open : undefined} onClick={() => (p.confirm ? setOpen((v) => !v) : void send())}>{busy ? "Working…" : p.label}</button>
      {open && p.confirm && (
        <span className="mt-2 block max-w-md rounded-xl border border-line-2 bg-ink-2 p-3 text-left">
          <span className="block text-sm text-[#cdd8ea]">{p.confirm}</span>
          <span className="mt-3 flex gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void send()}>Confirm</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
          </span>
        </span>
      )}
      <span aria-live="polite" className="block">
        {res && (
          <span className="mt-2 block max-w-md rounded-xl border border-line-2 bg-ink-2 p-3 text-left text-sm">
            <span className="block text-silver">{res.message ?? "Done."}</span>
            {pv && (
              <span className="mono mt-2 block break-words text-xs text-mute">
                Provider state: <strong className="text-silver">{pv.status}</strong>
                {pv.payAmount !== null && <> · invoiced {pv.payAmount} {pv.payCurrency ?? ""}</>}
                {pv.actuallyPaid !== null && <> · paid {pv.actuallyPaid} {pv.payCurrency ?? ""}</>}
                {pv.priceAmount !== null && <> · price {pv.priceAmount} {(pv.priceCurrency ?? "").toUpperCase()}</>}
                {pv.updatedAt && <> · updated {pv.updatedAt}</>}
              </span>
            )}
            {res.checks && pv && (
              <span className="mt-1 block text-xs text-mute">
                {Object.entries(res.checks).map(([k, ok]) => <span key={k} className="mr-3 inline-block">{CHECK_LABEL[k] ?? k}: <strong className={ok ? "text-ok" : "text-danger"}>{ok ? "matches" : "does not match"}</strong></span>)}
              </span>
            )}
          </span>
        )}
      </span>
      {err && <span role="alert" className="mt-1 block max-w-md text-xs text-danger">{err}</span>}
    </span>
  );
}
