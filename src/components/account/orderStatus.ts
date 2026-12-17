import type { OrderStatus } from "@prisma/client";

export type OrderStatusInfo = { label: string; detail: string; tone: "" | "badge-blue" | "badge-ok" | "badge-warn" | "badge-danger"; pending: boolean; payable: boolean };

/** Plain-language order states. Only CONFIRMED is ever described as paid. */
export const ORDER_STATUS: Record<OrderStatus, OrderStatusInfo> = {
  CREATED: { label: "Order created — no invoice yet", detail: "The order exists but the payment provider has not issued an invoice. You have not been charged.", tone: "", pending: true, payable: false },
  INVOICED: { label: "Invoice created — not paid yet", detail: "An invoice is waiting at the payment provider. Nothing has been received.", tone: "badge-blue", pending: true, payable: true },
  WAITING: { label: "Waiting for your payment", detail: "The payment provider has not seen a payment for this invoice yet.", tone: "badge-blue", pending: true, payable: true },
  CONFIRMING: { label: "Payment seen — waiting for network confirmations", detail: "A payment was detected and is being confirmed on its network. This is not complete yet; it usually takes minutes but can take longer when a network is busy.", tone: "badge-warn", pending: true, payable: false },
  PARTIALLY_PAID: { label: "Underpaid — not fulfilled", detail: "Less than the invoiced amount arrived, so the order has not been fulfilled. Complete the remaining amount on the same invoice, or contact support to ask for the partial payment to be returned.", tone: "badge-warn", pending: true, payable: true },
  CONFIRMED: { label: "Paid — your Enhanced Report is ready", detail: "The payment was confirmed on-chain and the Enhanced Report was delivered to your case.", tone: "badge-ok", pending: false, payable: false },
  EXPIRED: { label: "Invoice expired — not paid", detail: "The invoice expired before full payment arrived. Nothing was delivered. If you sent funds after it expired, contact support with the order ID.", tone: "", pending: false, payable: false },
  FAILED: { label: "Payment failed — not paid", detail: "The payment did not complete and nothing was delivered. If you believe funds left your wallet, contact support with the order ID.", tone: "badge-danger", pending: false, payable: false },
  REFUND_REQUESTED: { label: "Refund requested — under review", detail: "A refund request for this order is being reviewed. We will reply through your support ticket.", tone: "badge-warn", pending: false, payable: false },
  REFUNDED: { label: "Refunded", detail: "This order was refunded through the payment provider and the Enhanced Report access was withdrawn.", tone: "", pending: false, payable: false },
};

export const PRODUCT_LABEL: Record<string, string> = { guessfc_ultimate_month: "GuessFC Ultimate (one prepaid month)", guessfc_month: "GuessFC Premium (one prepaid month)", enhanced_report: "Enhanced Report (one-time)" };
