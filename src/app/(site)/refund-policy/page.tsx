import Link from "next/link";
import { getSetting } from "@/lib/settings";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/refund-policy";
export const metadata = docMeta({
  title: "Payments and refunds for reports and CS2 prediction passes",
  description: "How CS2Police reports and prediction passes work, including prices, crypto invoices via NOWPayments, delivery, underpayments, overpayments and refunds.",
  path: PATH,
});
export const revalidate = 3600;

export default async function Page() {
  const [cents, days] = await Promise.all([getSetting("price.enhanced_report_cents"), getSetting("premium.monitoring_days")]);
  const price = `$${(cents / 100).toFixed(2)}`;
  return (
    <DocPage path={PATH} crumb="Payments & refunds" eyebrow="Legal" h1="Payments and refunds policy" legal
      lead={<p>CS2Police offers Enhanced Reports and prepaid prediction passes. NOWPayments hosts the crypto checkout. This page explains delivery, what happens with underpayments and overpayments, and when and how refunds are made.</p>}>
      <article className="prose-cs">
        <h2 className="!mt-0">What you are buying</h2>
        <ul>
          <li><strong>One Enhanced Report for one case</strong>, priced at {price} USD. It is a one-time payment — no subscription, no renewal, no stored payment method.</li>
          <li>It includes a deeper public-account report, an optional evidence organiser, a downloadable private case summary and {days} days of private monitoring of the account’s public ban record.</li>
          <li>Enhanced Report tracks changes to the public Steam ban record. Check your dashboard for updates. Email requires a verified address and enabled alerts. A change does not prove which game or report caused it. Payment never buys a filing or enforcement action.</li>
          <li>Prediction passes cost US$29.99 for Premium (20 predictions per UTC day) or US$49.99 for Ultimate (unlimited available predictions). Each confirmed payment adds one calendar month after any existing access. Renewal is manual. No payment method is stored. Forecast availability varies with match schedules and team history.</li>
          <li>If access is missing, contact support with your order ID. Refunding a pass revokes the period associated with that payment.</li>
        </ul>

        <h2>How payment works</h2>
        <ol>
          <li>At checkout you choose a cryptocurrency and accept the terms. The price is fixed in US dollars and is set on our servers.</li>
          <li>We ask NOWPayments, our payment provider, to create an invoice, and send you to <strong>their hosted invoice page</strong>. The amount of cryptocurrency is quoted there by the provider at the current rate.</li>
          <li>You pay from your own wallet. NOWPayments notifies us as the payment progresses, and we check the result with the provider directly before delivering anything.</li>
        </ol>
        <ul>
          <li><strong>No card data.</strong> We do not accept cards and never see card details.</li>
          <li><strong>No custody.</strong> CS2Police never holds your wallet keys and does not hold customer funds in custody. Payments are received and settled by the provider.</li>
          <li><strong>Currency availability.</strong> A currency is offered only when the price is safely above that currency’s minimum payment at the provider. Currencies below their network minimum are shown as unavailable; we never raise the price to make one fit.</li>
          <li><strong>Network fees</strong> are set by the blockchain network and your wallet. We do not control or receive them.</li>
        </ul>

        <h2>Delivery</h2>
        <p>The Enhanced Report is delivered automatically to your case once the payment is <strong>confirmed on-chain</strong> — typically within minutes, but it can take longer when a network is busy. Your <Link href="/dashboard?tab=payments">order page</Link> shows the current state in plain words. An order that is waiting or confirming is pending, not paid; we never show a payment as successful before it is confirmed.</p>
        <p>If your payment shows as confirmed in your wallet but the order has not updated after a few hours, contact us with the order ID and the transaction ID and we will reconcile it by hand.</p>

        <h2>Underpayments</h2>
        <p>If less than the invoiced amount arrives, the order is marked “underpaid” and is <strong>not fulfilled</strong>. You can either send the remaining amount to the same invoice while it is still open, or ask us to return the partial payment. Send the exact amount shown on the invoice so that a wallet or exchange withdrawal fee does not leave it short.</p>

        <h2>Overpayments</h2>
        <p>If more than the invoiced amount arrives, the order is fulfilled and flagged for review. Contact us and we will arrange for the excess to be returned through the provider where the excess is larger than the cost of sending it back.</p>

        <h2>Expired invoices and wrong networks</h2>
        <ul>
          <li>An invoice that expires without full payment delivers nothing. If you sent funds after it expired, contact us with the transaction ID.</li>
          <li>Funds sent on a network other than the one shown on the invoice, or to an address that is not on the invoice, may be unrecoverable. We will ask the provider to help where recovery is technically possible, but cannot promise it.</li>
        </ul>

        <h2>When we refund</h2>
        <p>We will refund an order when:</p>
        <ul>
          <li>you paid in full and the Enhanced Report was not delivered, and we cannot deliver it;</li>
          <li>you were charged more than once for the same case;</li>
          <li>the Enhanced Report was materially not as described on the checkout page and we cannot put it right; or</li>
          <li>you underpaid and prefer to have the partial payment returned instead of completing it.</li>
        </ul>
        <p>Because the Enhanced Report is digital and delivered immediately after confirmation, we do not normally refund an order after it has been delivered and worked as described. In particular, <strong>the absence of a ban is not a ground for a refund</strong> — no outcome is promised or sold. If something else went wrong, tell us anyway; we would rather fix it. Nothing in this policy removes rights that the law gives you and that cannot be waived.</p>

        <h2>How to request a refund</h2>
        <ol>
          <li>Open the <Link href="/contact">contact form</Link> and choose the category <strong>“Refund”</strong>.</li>
          <li>Include your order ID (it starts with <code>ORD-</code>), what went wrong and, for crypto returns, the wallet address and network you want the funds sent to. Double-check the address — we cannot recover funds sent to an address you gave us in error.</li>
          <li>We reply through your support ticket. Signed-in users can follow the ticket on the contact page.</li>
        </ol>

        <h2>How refunds are paid</h2>
        <ul>
          <li>Crypto refunds are <strong>sent through the payment provider</strong>, in the cryptocurrency you paid with, to the address you supply.</li>
          <li><strong>Network fees and any provider processing fee may be deducted</strong> from the refunded amount. If the amount to be returned is smaller than the cost of sending it, a refund may not be possible.</li>
          <li>Refunds are based on the amount of cryptocurrency received. We do not compensate for exchange-rate movements between payment and refund.</li>
          <li>When an order is refunded, the Enhanced Report for that case and its monitoring entitlement are withdrawn.</li>
          <li>Timing depends on the provider and the network; we will tell you when the refund has been submitted.</li>
        </ul>

        <h2>Account restrictions</h2>
        <p>Accounts restricted for breaking the <Link href="/acceptable-use">Acceptable use policy</Link> may be blocked from checkout. A purchase made before a restriction is handled under this policy like any other.</p>

        <h2>Related documents</h2>
        <p>This policy is part of the <Link href="/terms">Terms of use</Link>. See also the <Link href="/disclaimer">Disclaimer</Link> and the <Link href="/privacy">Privacy notice</Link> for what payment data we keep.</p>
      </article>
    </DocPage>
  );
}
