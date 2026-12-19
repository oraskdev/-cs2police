import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The route is exercised with the admin gate replaced by a fixed actor; email goes to a recorder, never a provider.
vi.mock("@/lib/admin", () => ({
  adminRoute: (_perm: string, fn: (ctx: unknown) => Promise<Response>) => async (req: NextRequest) => {
    try {
      return await fn({ req, params: {}, auth: { user: { id: null, role: "OWNER" } }, log: async () => {} });
    } catch (e) {
      // The real wrapper turns HttpError into a JSON error response; mirror its status here.
      return Response.json({ error: String(e) }, { status: (e as { status?: number }).status ?? 500 });
    }
  },
}));
const sent: { to: string; subject: string; replyTo: string }[] = [];
let fail = "";
vi.mock("@/lib/email", () => ({
  sendOutreachEmail: async (to: string, subject: string, _text: string, replyTo: string) => {
    if (to === fail) return { status: "FAILED", detail: "resend HTTP 422" };
    sent.push({ to, subject, replyTo });
    return { status: "SENT" };
  },
}));

import { db } from "@/lib/db";
import { POST } from "@/app/api/admin/outreach/route";
import { catalogue } from "@/lib/outreach/catalogue";
import { identity, initial, type Lead } from "@/lib/outreach/model";

const withEmail = catalogue.filter((c) => c.email && c.category === "Hardware").slice(0, 3).map((c) => initial(c));
const domains = withEmail.map(identity);
const post = async (b: unknown) => {
  const res = await POST(new NextRequest("http://localhost:3000/api/admin/outreach", { method: "POST", headers: { origin: "http://localhost:3000", "content-type": "application/json" }, body: JSON.stringify(b) }), { params: Promise.resolve({}) } as never);
  return { status: res.status, body: await res.json() };
};
const clean = async () => { await db.outreachLead.deleteMany({ where: { domain: { in: domains } } }); };
beforeEach(async () => { await clean(); sent.length = 0; fail = ""; });
afterAll(clean);

describe("outreach: send all unsent drafts", () => {
  it("sends each draft once, marks it Contacted with a follow-up, and refuses a repeat", async () => {
    const r = await post({ action: "send", rows: withEmail, replyTo: "owner@example.invalid" });
    expect(r.status).toBe(200);
    expect(sent.map((s) => s.to)).toEqual(withEmail.map((l) => l.email));
    expect(sent.every((s) => s.replyTo === "owner@example.invalid")).toBe(true);
    for (const d of domains) {
      const row = await db.outreachLead.findUniqueOrThrow({ where: { domain: d } });
      const data = row.data as Lead;
      expect(data.stage).toBe("Contacted");
      expect(data.followUp).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    // Same request again (double click, stale tab): the rows changed, so nothing more is sent.
    const again = await post({ action: "send", rows: withEmail, replyTo: "owner@example.invalid" });
    expect(again.status).toBe(409);
    expect(sent).toHaveLength(withEmail.length);
  });

  it("puts a draft back when the provider refuses it, and never mails opted-out or address-less prospects", async () => {
    fail = withEmail[1].email;
    const r = await post({ action: "send", rows: withEmail, replyTo: "owner@example.invalid" });
    expect(r.body.results.map((x: { status: string }) => x.status)).toEqual(["SENT", "FAILED", "SENT"]);
    const back = (await db.outreachLead.findUniqueOrThrow({ where: { domain: domains[1] } })).data as Lead;
    expect(back.stage).toBe("Draft");
    expect(back.notes).toMatch(/Send failed/);

    await clean(); sent.length = 0; fail = "";
    await db.outreachLead.create({ data: { domain: domains[0], data: { ...withEmail[0], revision: undefined, stage: "Do not contact" } } });
    const blocked = await post({ action: "send", rows: [{ ...withEmail[0], revision: 1 }], replyTo: "owner@example.invalid" });
    expect(blocked.status).toBeGreaterThanOrEqual(400);
    const noAddress = await post({ action: "send", rows: [{ ...withEmail[2], email: "" }], replyTo: "owner@example.invalid" });
    expect(noAddress.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});
