"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const NAMES: Record<string, string> = {
  btc: "Bitcoin (BTC)", eth: "Ethereum (ETH)", ltc: "Litecoin (LTC)", usdtbsc: "Tether USDT — BNB Smart Chain (BEP-20)", usdcbsc: "USD Coin USDC — BNB Smart Chain (BEP-20)",
  usdtmatic: "Tether USDT — Polygon", trx: "TRON (TRX)", sol: "Solana (SOL)", xrp: "XRP", ton: "Toncoin (TON)", doge: "Dogecoin (DOGE)",
};

export function CheckoutForm({ caseId, priceUsd, currencies }: { caseId: string; priceUsd: string; currencies: { currency: string; available: boolean }[] }) {
  const router = useRouter();
  const [currency, setCurrency] = useState<string>("");
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ field: "currency" | "terms" | "form"; text: string } | null>(null);
  const firstRadio = useRef<HTMLInputElement>(null);
  const terms = useRef<HTMLInputElement>(null);
  const alertRef = useRef<HTMLParagraphElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!currency) { setErr({ field: "currency", text: "Choose the currency you want to pay with." }); firstRadio.current?.focus(); return; }
    if (!accept) { setErr({ field: "terms", text: "Please confirm that you have read and accept the terms to continue." }); terms.current?.focus(); return; }
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/checkout", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ case: caseId, currency, acceptTerms: true }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string; invoiceUrl?: string; order?: string };
      if (!r.ok || !j.invoiceUrl || !j.order) throw new Error(j.error ?? "The invoice could not be created. You have not been charged.");
      // Only ever leave for the payment provider's own hosted invoice page.
      const u = new URL(j.invoiceUrl);
      if (u.protocol !== "https:" || !/^(sandbox\.)?nowpayments\.io$/.test(u.hostname)) { router.push(`/checkout/${j.order}`); return; }
      window.location.assign(u.toString());
    } catch (e2) {
      setBusy(false);
      setErr({ field: "form", text: e2 instanceof Error ? e2.message : "Something went wrong. You have not been charged." });
      requestAnimationFrame(() => alertRef.current?.focus());
    }
  }

  const firstOk = currencies.findIndex((c) => c.available);
  return (
    <form onSubmit={submit} noValidate>
      <fieldset aria-describedby={err?.field === "currency" ? "co-err" : undefined}>
        <legend className="label">Pay with</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {currencies.map((c, i) => (
            <label key={c.currency} htmlFor={`cur-${c.currency}`} className={`flex min-h-11 items-start gap-3 rounded-xl border p-3 ${!c.available ? "cursor-not-allowed border-line opacity-60" : currency === c.currency ? "cursor-pointer border-blue bg-[rgba(66,141,255,.1)]" : "cursor-pointer border-line hover:border-line-2"}`}>
              <input ref={i === firstOk ? firstRadio : undefined} id={`cur-${c.currency}`} type="radio" name="currency" className="mt-0.5 shrink-0" value={c.currency} disabled={!c.available || busy} checked={currency === c.currency} onChange={() => { setCurrency(c.currency); setErr(null); }} aria-describedby={!c.available ? `cur-${c.currency}-n` : undefined} />
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold text-silver">{NAMES[c.currency] ?? c.currency.toUpperCase()}</span>
                {!c.available && <span id={`cur-${c.currency}-n`} className="block text-xs text-mute">Unavailable — below this currency’s network minimum right now</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor="co-terms" className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line p-3">
        <input ref={terms} id="co-terms" type="checkbox" className="mt-0.5 shrink-0" checked={accept} disabled={busy} required aria-required="true" aria-invalid={err?.field === "terms"} aria-describedby={err?.field === "terms" ? "co-err" : undefined} onChange={(e) => { setAccept(e.target.checked); setErr(null); }} />
        <span className="min-w-0 text-sm text-[#cdd8ea]">I have read and accept the <a className="text-blue-2 underline underline-offset-2" href="/terms" target="_blank" rel="noopener">Terms of use</a> and the <a className="text-blue-2 underline underline-offset-2" href="/refund-policy" target="_blank" rel="noopener">Payments &amp; refunds policy</a>. I understand that the Enhanced Report does not increase the chance of a ban and that crypto payments must be for the exact amount on the correct network.</span>
      </label>

      <p id="co-err" ref={alertRef} tabIndex={-1} className="mt-3 min-h-5 text-sm outline-none">{err && <span role="alert" className="text-danger">{err.text}</span>}</p>

      <button type="submit" className="btn btn-primary mt-1 w-full sm:w-auto" disabled={busy}>{busy ? "Creating your invoice…" : `Continue to payment — $${priceUsd} USD`}</button>
      <p className="hint">You will be taken to a hosted invoice page at NOWPayments to complete the payment. Nothing is charged on this page.</p>
    </form>
  );
}
