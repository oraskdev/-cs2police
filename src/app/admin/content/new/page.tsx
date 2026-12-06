import Link from "next/link";
import { adminPage } from "@/lib/admin";
import { env } from "@/lib/env";
import { CONTENT_TYPES, PUBLISH_RULES, localeOptions } from "@/lib/admin/content";
import { PageHead } from "@/components/admin/ui";
import { ContentEditor } from "@/components/admin/content/Editor";

export const metadata = { title: "New content" };

export default async function NewContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminPage("content.write");
  const sp = await searchParams;
  const type = typeof sp.type === "string" && (CONTENT_TYPES as readonly string[]).includes(sp.type) ? sp.type : "NEWS";
  return (
    <>
      <PageHead title="New content" lead="Creates a draft (version 1). Nothing is public until it is published." actions={<Link href="/admin/content" className="btn btn-ghost btn-sm">← Content</Link>} />
      <ContentEditor status="DRAFT" origin={env.origin} locales={await localeOptions()} canWrite rules={PUBLISH_RULES}
        initial={{ type, title: "", slug: "", locale: "en", description: "", body: "", category: "", sourceUrl: "", sourceName: "", sourcePublishedAt: "", canonicalOverride: "", noindex: false, scheduledFor: "" }} />
    </>
  );
}
