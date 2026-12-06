import { csvResponse } from "@/lib/http";
import { adminRoute, listParams } from "@/lib/admin";
import { actorOf, inclusiveTo } from "@/lib/admin/safety";
import { ORDER_STATUSES, ordersCsv } from "@/lib/admin/finance";
import type { OrderStatus } from "@prisma/client";

/** Accounting CSV for a date range (order creation date, UTC). Internal ids only; audited as `finance.export`. */
export const GET = adminRoute("finance.export", async (ctx) => {
  const lp = listParams(new URL(ctx.req.url).searchParams);
  const st = lp.get("status");
  const status = ORDER_STATUSES.includes(st as OrderStatus) ? (st as OrderStatus) : undefined;
  const { csv } = await ordersCsv({ from: lp.from, to: inclusiveTo(lp.get("to"), lp.to), status }, actorOf(ctx));
  const tag = `${lp.get("from") ?? "start"}_${lp.get("to") ?? "now"}`.replace(/[^0-9A-Za-z_-]/g, "");
  return csvResponse(`cs2police-orders-${tag}.csv`, csv);
});
