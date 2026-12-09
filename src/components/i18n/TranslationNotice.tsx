import Link from "next/link";
import type { PrefixedLocale } from "@/i18n/config";
import { getT } from "@/i18n/messages";
import { reviewStatus } from "@/lib/i18n-review";

/**
 * Honest label on localized pages whose translation has not been reviewed by a person yet (those pages are also
 * noindex). Reviewed pages show nothing.
 */
export async function TranslationNotice({ locale, path }: { locale: PrefixedLocale; path: string }) {
  if ((await reviewStatus(locale, path)) === "reviewed") return null;
  const t = getT(locale);
  return (
    <p className="mt-4 rounded-lg border border-line-2 bg-[rgba(66,141,255,.06)] px-3 py-2 text-sm text-mute" data-translation="machine">
      {t("i18n.machineNotice", "This page was translated automatically and has not been reviewed by a person yet. If something is unclear, the English version is authoritative.")}{" "}
      <Link href={path} hrefLang="en" lang="en" className="text-blue-2 underline underline-offset-4">English version</Link>
    </p>
  );
}
