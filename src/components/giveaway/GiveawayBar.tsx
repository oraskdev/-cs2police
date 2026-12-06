import { cache } from "react";
import { liveGiveawayForPromo } from "@/lib/giveaway";
import { GiveawayBarShell } from "./GiveawayBarShell";

/** One read per render pass, shared by the announcement bar and the homepage section. */
export const promoGiveaway = cache(liveGiveawayForPromo);

/**
 * Site-wide announcement bar, shown only while a giveaway is open for entries.
 *
 * It is rendered on the server inside the cached public layout, so it never shifts the page after load. A tiny
 * inline script, placed before the bar, hides it before first paint for visitors who dismissed this giveaway or
 * whose clock is already past the end date. Admin changes re-render the layout (see api/admin/giveaways/shared.ts).
 */
export async function GiveawayBar() {
  const g = await promoGiveaway();
  if (!g) return null;
  const key = `cs2p_gw_bar_${g.id}`;
  const starts = Date.parse(g.startsAt), ends = Date.parse(g.endsAt);
  const prePaint = `try{var n=Date.now();if(localStorage.getItem(${JSON.stringify(key)})==="1"||n>=${ends}||${starts}>n){var s=document.createElement("style");s.textContent="#gw-bar{display:none!important}";document.head.appendChild(s)}}catch(e){}`.replace(/</g, "\\u003c");
  // "Christmas Giveaway: win 1 of 10 pairs of CS2 gloves" already names itself; other titles get a "Giveaway:" prefix.
  const text = /giveaway/i.test(g.title) ? g.title : `Giveaway: ${g.title.charAt(0).toLowerCase()}${g.title.slice(1)}`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: prePaint }} />
      <GiveawayBarShell storageKey={key} startsAt={starts} endsAt={ends} text={text} />
    </>
  );
}
