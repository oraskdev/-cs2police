import Link from "next/link";
import type { ToolMeta } from "@/tools/types";
import { CATEGORY_LABEL } from "@/tools/types";
import { ToolIcon } from "./ToolIcon";
import { FavoriteButton } from "./ToolPreferences";
export function ToolCard({t,compact=false}:{t:Pick<ToolMeta,"slug"|"name"|"blurb"|"category">;compact?:boolean}){
 return <article className="panel panel-hover group flex h-full flex-col p-3 sm:p-4" data-tool-card={t.slug}>
  <div className="flex items-start justify-between gap-2"><Link href={`/${t.slug}`} prefetch={false} className="flex min-w-0 flex-1 items-center gap-2.5"><ToolIcon slug={t.slug} category={t.category}/><span className="display break-words text-[1.02rem] font-semibold leading-snug text-silver group-hover:text-blue-2">{t.name}</span></Link><FavoriteButton slug={t.slug} name={t.name}/></div>
  {!compact&&<span className="eyebrow mt-2 !text-[.65rem] !text-dim">{CATEGORY_LABEL[t.category]}</span>}
  <Link href={`/${t.slug}`} prefetch={false} className="mt-2 flex-1 text-sm leading-snug text-mute">{t.blurb}</Link>
 </article>;
}
