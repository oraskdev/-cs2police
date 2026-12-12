import { toolPath } from "@/tools/path";
import Link from "next/link";
import type { ToolMeta } from "@/tools/types";
import { DEPARTMENT_LABEL } from "@/tools/types";
import { IconTile, deptStyle } from "./icons/ToolIcon";
import { FavoriteButton } from "./favorites/FavoriteButton";

/** The star sits beside (not inside) the link so the card stays a single, valid link. */
/** Localized pages pass `href` (the localized URL), `deptLabel` and, for an untranslated card, `lang="en"`. */
export function ToolCard({ t, compact = false, star = true, href, lang, deptLabel }: { t: Pick<ToolMeta, "slug" | "name" | "blurb" | "department">; compact?: boolean; star?: boolean; href?: string; lang?: string; deptLabel?: string }) {
  return (
    <div className="relative h-full min-w-0">
      <Link href={href ?? toolPath(t.slug)} prefetch={false} className={`panel panel-hover ${t.slug === "passive-income-with-cs2police" ? "skin-reward-panel " : ""}group flex h-full min-w-0 gap-3.5 p-4${star ? " pe-12" : ""}`} style={deptStyle(t.department)} data-tool-card={t.slug}>
        <IconTile department={t.department} slug={t.slug} />
        <span className="flex min-w-0 flex-col">
          {!compact && <span className="eyebrow dept-label !text-[.65rem]">{deptLabel ?? DEPARTMENT_LABEL[t.department]}</span>}
          <span className={`display ${compact ? "" : "mt-1"} text-[1.05rem] font-semibold leading-snug text-silver group-hover:text-blue-2`} lang={lang}>{t.name}</span>
          <span className="mt-1 text-sm leading-snug text-mute" lang={lang}>{t.blurb}</span>
        </span>
      </Link>
      {star && <FavoriteButton kind="tool" refId={t.slug} label={t.name} variant="icon" className="absolute end-2 top-2" />}
    </div>
  );
}
