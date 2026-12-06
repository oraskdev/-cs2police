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

/** Microsoft Clarity (owner-supplied project). Same guards as the Google tag: public pages only, skipped on GPC / Do Not Track. */
export function claritySnippet(id: string): string {
  if (!/^[a-z0-9]{6,16}$/.test(id)) return "";
  return `(function(c,l,a,r,i,t,y){if(new RegExp(${JSON.stringify(GTAG_PRIVATE)}).test(location.pathname))return;if(navigator.globalPrivacyControl||navigator.doNotTrack==="1"||c.doNotTrack==="1")return;c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y)})(window,document,"clarity","script","${id}");`;
}
