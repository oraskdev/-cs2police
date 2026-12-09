/**
 * Refresh the vendored ByMykel/CSGO-API snapshot (stickers, Doppler phases and the skin catalogue).
 *
 * Usage: npx tsx scripts/refresh-ByMykel.ts [--commit <40-char sha>] [--dry-run]
 *
 * - Resolves the current commit of the default branch with `git ls-remote` (or uses --commit) and downloads the
 *   files pinned to that commit from raw.githubusercontent.com, so the snapshot records exactly what it was built from.
 * - Builds the trimmed datasets, validates them, and only replaces the vendored files when validation passes AND the
 *   new payload is not smaller than 90% of the current one. Otherwise the current files are left untouched.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import path from "node:path";
import { acceptRefresh, buildDopplerDataset, buildSkinDataset, buildStickerDataset, rawUrl, validateDopplerDataset, validateSkinDataset, validateStickerDataset, BYMYKEL_REPO_URL, type DopplerDataset, type SkinDataset, type StickerDataset } from "../src/tools/research/bymykel";

const DIR = path.resolve(__dirname, "../src/tools/research/data");
const STICKERS = path.join(DIR, "stickers.json.gz");
const DOPPLER = path.join(DIR, "doppler.json");
const SKINS = path.join(DIR, "skins.json.gz");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function resolveCommit(): string {
  const given = arg("--commit");
  if (given) {
    if (!/^[0-9a-f]{40}$/.test(given)) throw new Error("--commit must be a full 40-character SHA");
    return given;
  }
  const out = execFileSync("git", ["ls-remote", BYMYKEL_REPO_URL, "HEAD"], { encoding: "utf8", timeout: 60_000 });
  const sha = out.trim().split(/\s+/)[0];
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`Could not resolve HEAD of ${BYMYKEL_REPO_URL}`);
  return sha;
}

async function download(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(120_000), headers: { "User-Agent": "cs2police-data-refresh" } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function current<T>(file: string, gz: boolean): T | null {
  if (!existsSync(file)) return null;
  const buf = readFileSync(file);
  return JSON.parse((gz ? gunzipSync(buf) : buf).toString("utf8")) as T;
}

async function main() {
  const dry = process.argv.includes("--dry-run");
  const commit = resolveCommit();
  const fetchedAt = new Date().toISOString().slice(0, 10);
  console.log(`ByMykel/CSGO-API @ ${commit} (${fetchedAt})`);

  const stickers = buildStickerDataset(await download(rawUrl(commit, "stickers.json")), { commit, fetchedAt });
  validateStickerDataset(stickers);
  const skinsRaw = await download(rawUrl(commit, "skins.json"));
  const doppler = buildDopplerDataset(skinsRaw, { commit, fetchedAt });
  validateDopplerDataset(doppler);
  const skins = buildSkinDataset(skinsRaw, { commit, fetchedAt });
  validateSkinDataset(skins);

  const oldS = current<StickerDataset>(STICKERS, true);
  const oldD = current<DopplerDataset>(DOPPLER, false);
  const gs = acceptRefresh(oldS?.rows.length ?? 0, stickers.rows.length);
  const gd = acceptRefresh(oldD?.entries.length ?? 0, doppler.entries.length);
  const oldK = current<SkinDataset>(SKINS, true);
  const gk = acceptRefresh(oldK?.rows.length ?? 0, skins.rows.length);
  console.log(`skins: ${oldK?.rows.length ?? 0} -> ${skins.rows.length}`);
  console.log(`stickers: ${oldS?.rows.length ?? 0} -> ${stickers.rows.length}; doppler entries: ${oldD?.entries.length ?? 0} -> ${doppler.entries.length}`);
  if (!gs.ok || !gd.ok || !gk.ok) {
    console.error(`Refusing to replace the snapshot: ${[gs.reason, gd.reason, gk.reason].filter(Boolean).join("; ")}`);
    process.exit(1);
  }
  if (dry) { console.log("Dry run: validated, nothing written."); return; }
  writeFileSync(STICKERS, gzipSync(Buffer.from(JSON.stringify(stickers)), { level: 9 }));
  writeFileSync(DOPPLER, JSON.stringify(doppler) + "\n");
  writeFileSync(SKINS, gzipSync(Buffer.from(JSON.stringify(skins)), { level: 9 }));
  console.log(`Wrote ${path.relative(process.cwd(), STICKERS)} and ${path.relative(process.cwd(), DOPPLER)}. Update docs/DATA_SOURCES.md with the new commit.`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
