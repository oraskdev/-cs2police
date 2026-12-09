import Link from "next/link";
import type { ToolMeta } from "@/tools/types";
import { CATEGORY_LABEL } from "@/tools/types";
import { FavoriteButton } from "./favorites/FavoriteButton";

/** The star sits beside (not inside) the link so the card stays a single, valid link. */
export function ToolCard({ t, compact = false, star = true }: { t: Pick<ToolMeta, "slug" | "name" | "blurb" | "category">; compact?: boolean; star?: boolean }) {
  return (
    <div className="relative h-full">
      <Link href={`/${t.slug}`} prefetch={false} className={`panel panel-hover group flex h-full flex-col p-4${star ? " pr-12" : ""}`}>
        {!compact && <span className="eyebrow !text-[.65rem] !text-dim">{CATEGORY_LABEL[t.category]}</span>}
        <span className="display mt-1 text-[1.05rem] font-semibold text-silver group-hover:text-blue-2">{t.name}</span>
        <span className="mt-1 text-sm leading-snug text-mute">{t.blurb}</span>
      </Link>
      {star && <FavoriteButton kind="tool" refId={t.slug} label={t.name} variant="icon" className="absolute right-2 top-2" />}
    </div>
  );
}
