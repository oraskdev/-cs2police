import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { PRIVATE_META } from "@/lib/seo";
import { isSteamId64, allFormats } from "@/lib/steam/ids";
import { getProfile } from "@/lib/steam/api";
import { withInsights } from "@/lib/steam/insights";
import { isTrackedProfile } from "@/lib/steam/tracked-profile";
import { rateLimit } from "@/lib/ratelimit";
import { ipHash } from "@/lib/crypto";
import { getSetting } from "@/lib/settings";
import { Crumbs, Notice } from "@/components/ui";
import { ProfileCard } from "@/tools/steam/ProfileCard";

// Lookup results are never indexed: no public pages about individual accounts.
export const metadata = { title: "Profile lookup result", ...PRIVATE_META };
export const dynamic = "force-dynamic";

export default async function LookupPage({ params }: { params: Promise<{ steamid: string }> }) {
  const { steamid } = await params;
  if (!isSteamId64(steamid)) notFound();
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? "0.0.0.0").trim();
  const rl = await rateLimit(`lookup:${ipHash(ip)}`, await getSetting("limit.lookups_per_minute"), 60);
  const f = allFormats(steamid);
  const profile = rl.ok ? await withInsights(await getProfile(steamid)) : null;
  if (profile?.summary) profile.featuredProfile = await isTrackedProfile(steamid);
  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Steam profile checker", href: "/steam-profile-checker" }, { name: "Result" }]} />
      <h1 className="mt-5 text-3xl font-bold">Profile lookup result</h1>
      <div className="panel mt-6 p-4 md:p-6">
        {profile ? <ProfileCard p={profile} showActions /> : <Notice tone="warn" title="Too many lookups">Please wait a minute and reload this page.</Notice>}
      </div>
      <div className="panel mt-6 p-4 md:p-6">
        <h2 className="text-xl font-bold">SteamID formats</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {[["SteamID64", f.steamId64], ["SteamID3", f.steamId3], ["SteamID2", f.steamId2], ["Account ID", String(f.accountId)]].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line py-2"><dt className="text-mute">{k}</dt><dd className="mono break-all text-silver">{v}</dd></div>
          ))}
        </dl>
      </div>
      <div className="mt-6"><Notice>This page shows public Steam data only and is not indexed by search engines. Nothing here is an accusation: account age, privacy settings or past bans do not show that someone is cheating.</Notice></div>
    </div>
  );
}
