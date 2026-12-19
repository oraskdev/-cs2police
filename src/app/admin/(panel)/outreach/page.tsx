import { adminPage } from "@/lib/admin";
import { db } from "@/lib/db";
import { PageHead } from "@/components/admin/ui";
import { upgradeOriginal } from "@/lib/outreach/previous";
import { initial, lead, identity, refreshDraft } from "@/lib/outreach/model";
import { catalogue, classifySaved } from "@/lib/outreach/catalogue";
import { OUTREACH_ADDRESS } from "@/lib/email";
import Outreach from "./Outreach";
export const metadata = {
  title: "Partnership outreach",
  robots: { index: false, follow: false },
};
export default async function OutreachPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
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
    catalogue.map((c) => {
      const l = initial(c, verified);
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
          classifySaved(
            lead.parse({ ...(r.data as object), revision: r.revision }),
          ),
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
        skinOnly={(await searchParams).category === "skin-betting"}
        audienceVerified={verified}
        replyDefault={OUTREACH_ADDRESS}
        today={new Date().toISOString().slice(0, 10)}
      />
    </>
  );
}
