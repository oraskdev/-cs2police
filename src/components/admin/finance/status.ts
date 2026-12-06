import type { OrderStatus } from "@prisma/client";

/** Badge tone for an order status. The status text is always shown next to it, so colour is never the only signal. */
export const statusTone = (s: OrderStatus) => (s === "CONFIRMED" ? "badge-ok" : s === "FAILED" || s === "EXPIRED" ? "badge-danger" : s === "REFUNDED" || s === "REFUND_REQUESTED" || s === "PARTIALLY_PAID" ? "badge-warn" : "badge-blue");
