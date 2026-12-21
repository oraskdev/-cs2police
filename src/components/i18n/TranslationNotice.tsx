import Link from "next/link";
import type { PrefixedLocale } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { reviewEntry } from "@/lib/i18n-review";

/**
 * Honest label on localized pages whose translation has not been reviewed by a person yet. Automated editorial clearance retains disclosure.
 */
export async function TranslationNotice({ locale, path }: { locale: PrefixedLocale; path: string }) {
  const entry = await reviewEntry(locale, path);
  if (entry?.status === "reviewed" && !entry.automated) return null;
  const t = getT(locale);
  return (
    <p className="mt-4 rounded-lg border border-line-2 bg-[rgba(66,141,255,.06)] px-3 py-2 text-sm text-mute" data-translation="machine" data-editorial-review={entry?.automated ? "approved" : undefined}>
      {t("i18n.machineNotice", "This page was translated automatically and has not been reviewed by a person yet. If something is unclear, the English version is authoritative.")}{" "}
      <Link href={path} hrefLang="en" lang="en" className="text-blue-2 underline underline-offset-4">English version</Link>
    </p>
  );
}
