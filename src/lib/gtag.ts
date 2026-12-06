/**
 * Google tag (owner-supplied container), placed first in <head>.
 * Privacy guards: it is never loaded on private areas (admin, dashboard, cases, checkout, lookups, sign-in,
 * embeds), so private URLs such as case ids or looked-up SteamIDs are never sent to Google, and it is skipped
 * when the browser sends Global Privacy Control or Do Not Track.
 */
export const GTAG_PRIVATE = "^/(admin|dashboard|cases|checkout|lookup|signin|embed)(/|$)";

export function googleTagSnippet(id: string): string {
  if (!/^GTM-[A-Z0-9]{4,12}$/.test(id)) return "";
  return `(function(w,d,n){if(new RegExp(${JSON.stringify(GTAG_PRIVATE)}).test(location.pathname))return;if(n.globalPrivacyControl||n.doNotTrack==="1"||w.doNotTrack==="1")return;var s=d.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtm.js?id=${id}";d.head.appendChild(s);w.dataLayer=w.dataLayer||[];w.gtag=function(){w.dataLayer.push(arguments)};w.gtag("js",new Date())})(window,document,navigator);`;
}
