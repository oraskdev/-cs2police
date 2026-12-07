import { createHmac } from "node:crypto";
import { env } from "../env";
import { safeEqual } from "../crypto";
import { providerFetch } from "../usage";

/** NOWPayments adapter. Hosted invoices only: we never hold funds or wallet keys. */
function base(): string {
  return env.nowpaymentsSandbox ? "https://api-sandbox.nowpayments.io/v1" : "https://api.nowpayments.io/v1";
}

function headers(): Record<string, string> {
  const k = env.nowpaymentsApiKey;
  if (!k) throw new Error("NOWPAYMENTS_API_KEY is not configured");
  return { "x-api-key": k, "Content-Type": "application/json" };
}

export async function providerStatus(): Promise<boolean> {
  try {
    const r = await providerFetch("nowpayments", `${base()}/status`, {}, { retries: 0, timeoutMs: 5000 });
    return ((await r.json()) as { message?: string }).message === "OK";
  } catch { return false; }
}

export type MinAmount = { currency: string; minCrypto: number; minUsd: number };

export async function minAmount(currency: string): Promise<MinAmount | null> {
  try {
    const r = await providerFetch("nowpayments", `${base()}/min-amount?currency_from=${encodeURIComponent(currency)}&fiat_equivalent=usd&is_fixed_rate=false&is_fee_paid_by_user=false`, { headers: headers() }, { retries: 1 });
    if (!r.ok) return null;
    const j = (await r.json()) as { min_amount?: number; fiat_equivalent?: number };
    if (typeof j.min_amount !== "number" || typeof j.fiat_equivalent !== "number") return null;
    return { currency, minCrypto: j.min_amount, minUsd: j.fiat_equivalent };
  } catch { return null; }
}

export type Invoice = { id: string; invoiceUrl: string };

export async function createInvoice(p: { priceUsd: number; orderId: string; description: string }): Promise<Invoice> {
  const r = await providerFetch("nowpayments", `${base()}/invoice`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      price_amount: p.priceUsd,
      price_currency: "usd",
      // Omitted on purpose. Sending pay_currency opens the invoice already locked
      // to that coin (Bitcoin, when it is first in the list). Leaving it out shows
      // the coins enabled on the NOWPayments account so the customer can choose.
      order_id: p.orderId,
      order_description: p.description,
      ipn_callback_url: `${env.origin}/api/payments/nowpayments/ipn`,
      success_url: `${env.origin}/checkout/${p.orderId}`,
      cancel_url: `${env.origin}/checkout/${p.orderId}`,
      is_fixed_rate: false,
      is_fee_paid_by_user: false,
    }),
  }, { retries: 0, timeoutMs: 15000 });
  const j = (await r.json()) as { id?: string | number; invoice_url?: string; message?: string };
  if (!r.ok || !j.id || !j.invoice_url || !/^https:\/\/(sandbox\.)?nowpayments\.io\//.test(j.invoice_url)) throw new Error(`invoice rejected: ${j.message ?? r.status}`);
  return { id: String(j.id), invoiceUrl: j.invoice_url };
}

export type ProviderPayment = { payment_id: number | string; payment_status: string; pay_currency?: string; price_amount?: number; price_currency?: string; pay_amount?: number; actually_paid?: number; order_id?: string; invoice_id?: number | string | null; outcome_amount?: number; outcome_currency?: string; payin_hash?: string | null; fee?: { currency?: string; depositFee?: number; withdrawalFee?: number; serviceFee?: number } | null; updated_at?: string | number };

/** Server-to-server confirmation of a payment's state, independent of the webhook body. */
export async function getPayment(paymentId: string): Promise<ProviderPayment | null> {
  try {
    const r = await providerFetch("nowpayments", `${base()}/payment/${encodeURIComponent(paymentId)}`, { headers: headers() }, { retries: 1 });
    if (!r.ok) return null;
    return (await r.json()) as ProviderPayment;
  } catch { return null; }
}

/** NOWPayments signs the JSON body with keys sorted alphabetically (recursively), HMAC-SHA512, hex. */
export function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.keys(v as Record<string, unknown>).sort().reduce<Record<string, unknown>>((acc, k) => { acc[k] = sortKeys((v as Record<string, unknown>)[k]); return acc; }, {});
  }
  return v;
}

export function signIpn(payload: unknown, secret: string): string {
  return createHmac("sha512", secret).update(JSON.stringify(sortKeys(payload))).digest("hex");
}

export function verifyIpn(payload: unknown, signature: string | null, secret: string | undefined): boolean {
  if (!signature || !secret || !/^[0-9a-f]{128}$/i.test(signature)) return false;
  return safeEqual(signIpn(payload, secret), signature.toLowerCase());
}
