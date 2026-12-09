/**
 * Rebuild src/tools/research/data/weapons.json from CS2's own weapons.vdata, as mirrored by SteamDatabase/GameTracking-CS2.
 *
 * Usage: npx tsx scripts/refresh-weapon-vdata.ts [--commit <40-char sha>] [--dry-run]
 *
 * Downloads game/csgo/pak01_dir/scripts/weapons.vdata and game/csgo/steam.inf pinned to one commit, parses the KV3 file,
 * extracts damage / armour ratio / penetration / range values for every firearm, validates, and refuses to write if the
 * new table has fewer than 90% of the current weapons.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { extractWeapons, parseKv3 } from "../src/tools/research/vdata";
import { acceptRefresh } from "../src/tools/research/bymykel";

const REPO = "https://github.com/SteamDatabase/GameTracking-CS2";
const RAW = (sha: string, f: string) => `https://raw.githubusercontent.com/SteamDatabase/GameTracking-CS2/${sha}/${f}`;
const OUT = path.resolve(__dirname, "../src/tools/research/data/weapons.json");

/** Display names for the internal class names (the game's own English names). */
const NAMES: Record<string, string> = {
  weapon_ak47: "AK-47", weapon_aug: "AUG", weapon_awp: "AWP", weapon_bizon: "PP-Bizon", weapon_cz75a: "CZ75-Auto", weapon_deagle: "Desert Eagle",
  weapon_elite: "Dual Berettas", weapon_famas: "FAMAS", weapon_fiveseven: "Five-SeveN", weapon_g3sg1: "G3SG1", weapon_galilar: "Galil AR", weapon_glock: "Glock-18",
  weapon_hkp2000: "P2000", weapon_m249: "M249", weapon_m4a1: "M4A4", weapon_m4a1_silencer: "M4A1-S", weapon_mac10: "MAC-10", weapon_mag7: "MAG-7",
  weapon_mp5sd: "MP5-SD", weapon_mp7: "MP7", weapon_mp9: "MP9", weapon_negev: "Negev", weapon_nova: "Nova", weapon_p250: "P250", weapon_p90: "P90",
  weapon_revolver: "R8 Revolver", weapon_sawedoff: "Sawed-Off", weapon_scar20: "SCAR-20", weapon_sg556: "SG 553", weapon_ssg08: "SSG 08", weapon_taser: "Zeus x27",
  weapon_tec9: "Tec-9", weapon_ump45: "UMP-45", weapon_usp_silencer: "USP-S", weapon_xm1014: "XM1014",
};

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };

async function text(url: string): Promise<string> {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000), headers: { "User-Agent": "cs2police-data-refresh" } });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

async function main() {
  const sha = arg("--commit") ?? execFileSync("git", ["ls-remote", REPO, "refs/heads/master"], { encoding: "utf8", timeout: 60_000 }).trim().split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Could not resolve a commit SHA");
  const vdata = await text(RAW(sha, "game/csgo/pak01_dir/scripts/weapons.vdata"));
  const inf = await text(RAW(sha, "game/csgo/steam.inf"));
  const patch = /PatchVersion=([\d.]+)/.exec(inf)?.[1];
  const date = /VersionDate=([^\r\n]+)/.exec(inf)?.[1];
  if (!patch || !date) throw new Error("steam.inf missing PatchVersion/VersionDate");

  const weapons = extractWeapons(parseKv3(vdata)).map((w) => {
    const name = NAMES[w.id];
    if (!name) throw new Error(`No display name for ${w.id}; add it to NAMES`);
    return { name, ...w };
  });
  if (weapons.length < 30) throw new Error(`Only ${weapons.length} firearms parsed`);
  for (const w of weapons) {
    if (w.damage <= 0 || w.damage > 500) throw new Error(`${w.id}: implausible damage ${w.damage}`);
    if (w.penetration < 0 || w.penetration > 10) throw new Error(`${w.id}: implausible penetration ${w.penetration}`);
    if (w.rangeModifier <= 0 || w.rangeModifier > 1) throw new Error(`${w.id}: implausible range modifier ${w.rangeModifier}`);
  }
  const old = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, "utf8")) as { weapons: unknown[] }).weapons.length : 0;
  const g = acceptRefresh(old, weapons.length);
  if (!g.ok) { console.error(`Refusing to replace weapons.json: ${g.reason}`); process.exit(1); }
  const doc = { v: 1, source: { repo: "SteamDatabase/GameTracking-CS2", commit: sha, file: "game/csgo/pak01_dir/scripts/weapons.vdata", build: patch, buildDate: date, fetchedAt: new Date().toISOString().slice(0, 10) }, weapons };
  console.log(`GameTracking-CS2 @ ${sha}, build ${patch} (${date}): ${old} -> ${weapons.length} weapons`);
  if (process.argv.includes("--dry-run")) return;
  writeFileSync(OUT, JSON.stringify(doc, null, 1) + "\n");
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
