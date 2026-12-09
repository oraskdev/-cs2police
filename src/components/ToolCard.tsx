import Link from "next/link";
import type { ToolMeta } from "@/tools/types";
import { DEPARTMENT_LABEL } from "@/tools/types";
import { IconTile, deptStyle } from "./icons/ToolIcon";
import { FavoriteButton } from "./favorites/FavoriteButton";

/** The star sits beside (not inside) the link so the card stays a single, valid link. */
export function ToolCard({ t, compact = false, star = true }: { t: Pick<ToolMeta, "slug" | "name" | "blurb" | "department">; compact?: boolean; star?: boolean }) {
  return (
    <div className="relative h-full min-w-0">
      <Link href={`/${t.slug}`} prefetch={false} className={`panel panel-hover group flex h-full min-w-0 gap-3.5 p-4${star ? " pr-12" : ""}`} style={deptStyle(t.department)} data-tool-card={t.slug}>
        <IconTile department={t.department} slug={t.slug} />
        <span className="flex min-w-0 flex-col">
          {!compact && <span className="eyebrow dept-label !text-[.65rem]">{DEPARTMENT_LABEL[t.department]}</span>}
          <span className={`display ${compact ? "" : "mt-1"} text-[1.05rem] font-semibold leading-snug text-silver group-hover:text-blue-2`}>{t.name}</span>
          <span className="mt-1 text-sm leading-snug text-mute">{t.blurb}</span>
        </span>
      </Link>
      {star && <FavoriteButton kind="tool" refId={t.slug} label={t.name} variant="icon" className="absolute right-2 top-2" />}
    </div>
  );
}
