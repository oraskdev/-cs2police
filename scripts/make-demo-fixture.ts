/**
 * Builds a small, anonymised JSON test fixture from a real CS2 demo (the demo itself is never committed).
 *
 *   npx tsx scripts/make-demo-fixture.ts <path/to/demo.dem> <out.json>
 *
 * Runs the same isolated parser process the server uses (worker/demo-parse.cjs), then replaces every player name
 * with "Player N" and every SteamID with a synthetic one (76561190000000NNN), ordered by the original SteamID so
 * the mapping is stable. Used for tests/fixtures/demo/valve-mirage-raw.json (source: the public awpy-fixtures
 * "valve-de_mirage-472514809" demo, sha256 2e0a4f9a…).
 */
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";

const [demo, out] = process.argv.slice(2);
if (!demo || !out) { console.error("usage: tsx scripts/make-demo-fixture.ts <demo.dem> <out.json>"); process.exit(1); }
const raw = JSON.parse(execFileSync(process.execPath, [path.join(process.cwd(), "worker/demo-parse.cjs"), demo], { maxBuffer: 64 * 1024 * 1024 }).toString("utf8"));

const ids = new Set<string>();
const visit = (v: unknown) => { if (Array.isArray(v)) v.forEach(visit); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (/steamid$/.test(k) && typeof x === "string" && /^\d{17}$/.test(x)) ids.add(x); else visit(x); } };
visit(raw);
const sorted = [...ids].sort();
const idMap = new Map(sorted.map((id, i) => [id, `76561190000000${String(i + 1).padStart(3, "0")}`]));
const nameMap = new Map<string, string>();
const nameKeys = ["name", "attacker_name", "user_name", "assister_name"];
// Names are mapped through the SteamID they belong to, so the same player gets the same alias everywhere.
const rewrite = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(rewrite);
  if (!v || typeof v !== "object") return v;
  const o = v as Record<string, unknown>;
  const outObj: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(o)) {
    if (/steamid$/.test(k) && typeof x === "string" && idMap.has(x)) outObj[k] = idMap.get(x);
    else if (nameKeys.includes(k) && typeof x === "string") {
      const idKey = k === "name" ? "steamid" : k.replace(/name$/, "steamid");
      const id = typeof o[idKey] === "string" ? (o[idKey] as string) : "";
      if (!nameMap.has(x)) nameMap.set(x, idMap.has(id) ? `Player ${sorted.indexOf(id) + 1}` : `Player ?${nameMap.size + 1}`);
      outObj[k] = nameMap.get(x);
    } else outObj[k] = rewrite(x);
  }
  return outObj;
};
writeFileSync(out, JSON.stringify(rewrite(raw)));
console.log(`wrote ${out}: ${sorted.length} players anonymised`);
