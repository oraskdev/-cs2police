import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/ui";
import { upgradeOriginal } from "@/lib/outreach/previous";
import {
  contact,
  initial,
  lead,
  identity,
  refreshDraft,
} from "@/lib/outreach/model";
import directory from "@/lib/outreach/directory.json";
import Outreach from "./Outreach";
export const metadata = {
  title: "Partnership outreach",
  robots: { index: false, follow: false },
};
export default async function OutreachPage() {
  await adminPage("finance.manage");
  const verified = await db.user
    .count({
      where: {
        state: "ACTIVE",
        role: "USER",
        steamId: { startsWith: "7656119" },
      },
    })
    .then((n) => n > 50000)
    .catch(() => false);
  const rows = new Map(
    directory.map((c) => {
      const l = initial(contact.parse(c), verified);
      return [identity(l), l];
    }),
  );
  for (const r of await db.outreachLead.findMany({
    orderBy: { domain: "asc" },
  })) {
    rows.set(
      r.domain,
      refreshDraft(
        upgradeOriginal(
          lead.parse({ ...(r.data as object), revision: r.revision }),
          verified,
        ),
        verified,
      ),
    );
  }
  return (
    <>
      <PageHead
        title="Partnership outreach"
        lead="Prepare individual pitches, track replies and plan follow-ups."
      />
      <Outreach
        initialRows={[...rows.values()]}
        audienceVerified={verified}
        today={new Date().toISOString().slice(0, 10)}
      />
    </>
  );
}
