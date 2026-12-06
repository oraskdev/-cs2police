import { NextResponse } from "next/server";
import { createInvoice } from "@/lib/payments/nowpayments";
import { env } from "@/lib/env";
import { publicId } from "@/lib/crypto";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!env.nowpaymentsApiKey) {
    return NextResponse.json({ error: "Payments are not configured." }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const profile = typeof body.profile === "string" ? body.profile.slice(0, 200) : "";
  const reason = typeof body.reason === "string" ? body.reason.slice(0, 80) : "Aim Hacking";

  const orderId = publicId("SIM");
  const description = `CS2Police Report Simulation Donation ($2.99) — ${reason}${profile ? ` · ${profile}` : ""}`.slice(0, 200);

  try {
    // Use a widely supported stablecoin; the hosted invoice still lets the user switch.
    const inv = await createInvoice({
      priceUsd: 2.99,
      payCurrency: "usdtbsc",
      orderId,
      description,
    });

    return NextResponse.json({
      invoiceUrl: inv.invoiceUrl,
      orderId,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Provider error";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
