import Link from "next/link";
import { notFound } from "next/navigation";
import { pageUser } from "@/lib/guard";
import { db } from "@/lib/db";
import { checkoutOptions } from "@/lib/payments/orders";
import { getSetting } from "@/lib/settings";
import { Crumbs, Notice } from "@/components/ui";
import { CheckoutForm } from "@/components/account/CheckoutForm";

export const metadata = { title: "Checkout — Enhanced Report" };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ case?: string }> }) {
  const sp = await searchParams;
  const pid = typeof sp.case === "string" && /^CSP-[A-Z0-9]{6,16}$/.test(sp.case) ? sp.case : null;
  const { user } = await pageUser(pid ? `/checkout?case=${pid}` : "/dashboard?tab=cases");

  if (!pid) {
    return (
      <div className="container-x pb-8 pt-6 md:pt-10">
        <Crumbs items={[{ name: "Home", href: "/" }, { name: "Dashboard", href: "/dashboard" }, { name: "Checkout" }]} />
        <h1 className="mt-5 text-3xl font-bold md:text-4xl">Enhanced Report checkout</h1>
        <div className="mt-6 max-w-2xl"><Notice title="Choose a case first">An Enhanced Report is bought for one of your private cases. Open a case and use “Get Enhanced Report” there.</Notice></div>
        <div className="mt-5 flex flex-wrap gap-2"><Link href="/dashboard?tab=cases" className="btn btn-primary">Your cases</Link><Link href="/report-cs2-player" className="btn btn-ghost">Prepare a report</Link></div>
      </div>
    );
  }

  // Object-level check: the case must belong to the signed-in user.
  const c = await db.case.findFirst({ where: { publicId: pid, reporterId: user.id, removedAt: null } });
  if (!c) notFound();

  const days = await getSetting("premium.monitoring_days");
  let opts: Awaited<ReturnType<typeof checkoutOptions>> | null = null;
  try { opts = await checkoutOptions(); } catch { opts = null; }
  const price = opts ? (opts.priceCents / 100).toFixed(2) : null;
  const blocked =
    c.enhanced ? null
    : user.restrictCheckout ? "Checkout is restricted on your account. You can appeal through the contact form (category “Account appeal”)."
    : !opts ? "The payment provider could not be reached, so checkout is unavailable right now. You have not been charged. Please try again later."
    : !opts.enabled ? `${opts.reason ?? "Checkout is unavailable."} You cannot be charged while checkout is off.`
    : null;

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Dashboard", href: "/dashboard" }, { name: c.publicId, href: `/cases/${c.publicId}` }, { name: "Checkout" }]} />
      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">One-time purchase · no subscription</p>
        <h1 className="mt-1 text-3xl font-bold md:text-4xl">Enhanced Report</h1>
        <p className="mt-3 text-mute">For case <Link className="mono text-blue-2 underline underline-offset-2" href={`/cases/${c.publicId}`}>{c.publicId}</Link> · {c.targetName ?? "Unknown player"} · <span className="mono break-all">{c.targetSteamId}</span></p>
      </header>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="panel p-4 sm:p-5" aria-labelledby="inc-h">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="inc-h" className="text-xl font-bold">What is included</h2>
              {price && <p className="mono text-2xl font-bold text-silver">${price} <span className="text-sm font-semibold text-mute">USD, one-time</span></p>}
            </div>
            <ul className="mt-4 grid gap-3 text-sm leading-relaxed text-[#cdd8ea]">
              <li><strong className="text-silver">Deeper public-account report.</strong> Account age, Steam level, CS2 playtime where the profile shares it, visibility, every SteamID format and the public ban record with any changes we have observed — from the official Steam Web API only.</li>
              <li><strong className="text-silver">Evidence organiser (optional).</strong> Structured entries for rounds, ticks or timestamps and short descriptions, stored encrypted.</li>
              <li><strong className="text-silver">Downloadable private case summary.</strong> One Markdown file with your case details, notes, organised evidence and the report snapshot.</li>
              <li><strong className="text-silver">{days}-day private public-ban monitoring.</strong> We watch the account’s public ban record for {days} days. Notifications are opt-in and off by default.</li>
            </ul>
          </section>

          <section className="panel p-4 sm:p-5" aria-labelledby="pay-h">
            <h2 id="pay-h" className="text-xl font-bold">Payment</h2>
            {c.enhanced ? (
              <div className="mt-4">
                <Notice tone="ok" title="This case already has an Enhanced Report">There is nothing to pay.</Notice>
                <Link href={`/cases/${c.publicId}/enhanced`} className="btn btn-primary mt-4">Open Enhanced Report</Link>
              </div>
            ) : blocked || !opts || !price ? (
              <div className="mt-4">
                <Notice tone="warn" title="Checkout is not available">{blocked}</Notice>
                <div className="mt-4 flex flex-wrap gap-2"><Link href={`/cases/${c.publicId}`} className="btn btn-ghost">Back to your case</Link><Link href="/contact" className="btn btn-ghost">Contact support</Link></div>
              </div>
            ) : (
              <div className="mt-4"><CheckoutForm caseId={c.publicId} priceUsd={price} currencies={opts.currencies.map((x) => ({ currency: x.currency, available: x.ok }))} /></div>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <Notice tone="warn" title="No guarantee">An Enhanced Report does not increase the chance of a ban and does not add report volume. It is not sent to Valve. Valve alone decides what happens to a report and does not tell anyone the outcome.</Notice>
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Delivery</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">Delivered automatically to this case after your payment is confirmed on-chain — typically within minutes, but it can take longer when a network is busy. Until then the order shows as pending, not paid.</p>
          </div>
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Before you pay with crypto</h2>
            <ul className="mt-2 grid gap-2 text-sm leading-relaxed text-mute">
              <li>• Send the <strong className="text-silver">exact amount</strong> shown on the invoice, on the <strong className="text-silver">correct network</strong>. Funds sent on the wrong network may be unrecoverable.</li>
              <li>• Underpayments are <strong className="text-silver">not fulfilled</strong> until the remaining amount is completed.</li>
              <li>• Network fees are set by the network and your wallet. We do not control or receive them.</li>
              <li>• The price is fixed in USD; the crypto amount is quoted by the payment provider when the invoice is created.</li>
              <li>• Payments are processed by NOWPayments on their hosted invoice page. CS2Police never holds your wallet keys or your funds in custody.</li>
            </ul>
          </div>
          <div className="panel p-4 sm:p-5">
            <h2 className="display text-base font-semibold">Refunds and help</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">Read the <Link className="text-blue-2 underline underline-offset-2" href="/refund-policy">Payments &amp; refunds policy</Link> before paying. For any payment question, use the <Link className="text-blue-2 underline underline-offset-2" href="/contact">contact form</Link> and include your order ID.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
