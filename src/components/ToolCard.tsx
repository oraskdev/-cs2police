import Link from "next/link";
import type { ToolMeta } from "@/tools/types";
import { CATEGORY_LABEL } from "@/tools/types";

export function ToolCard({ t, compact = false }: { t: Pick<ToolMeta, "slug" | "name" | "blurb" | "category">; compact?: boolean }) {
  return (
    <Link href={`/${t.slug}`} prefetch={false} className="panel panel-hover group flex h-full flex-col p-4">
      {!compact && <span className="eyebrow !text-[.65rem] !text-dim">{CATEGORY_LABEL[t.category]}</span>}
      <span className="display mt-1 text-[1.05rem] font-semibold text-silver group-hover:text-blue-2">{t.name}</span>
      <span className="mt-1 text-sm leading-snug text-mute">{t.blurb}</span>
    </Link>
  );
}
