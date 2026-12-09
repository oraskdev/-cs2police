/**
 * Build step: writes the applied SEO title/description changes (SeoOverride, status APPLIED or LIVE) to
 * src/generated/seo-overrides.json, which pageMeta() reads. Never fails the build: when the database is not
 * reachable the existing file is kept and the admin page keeps showing the changes as "waiting for deploy".
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { exportMap } from "../src/lib/seo-overrides-core";

const out = join(process.cwd(), "src/generated/seo-overrides.json");

async function main() {
  if (!process.env.DATABASE_URL) { console.log("[seo-overrides] DATABASE_URL not set; keeping the existing file."); return; }
  const db = new PrismaClient();
  try {
    const rows = await Promise.race([
      db.seoOverride.findMany({ where: { status: { in: ["APPLIED", "LIVE"] } }, select: { path: true, title: true, description: true, status: true, appliedAt: true } }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 15_000)),
    ]);
    const next = JSON.stringify(exportMap(rows), null, 2) + "\n";
    let prev = "";
    try { prev = readFileSync(out, "utf8"); } catch { /* first run */ }
    if (prev !== next) writeFileSync(out, next);
    console.log(`[seo-overrides] ${Object.keys(JSON.parse(next)).length} applied change(s) exported.`);
  } catch (e) {
    console.log(`[seo-overrides] database not reachable (${e instanceof Error ? e.message.split("\n")[0].slice(0, 120) : "error"}); keeping the existing file.`);
  } finally {
    await db.$disconnect().catch(() => {});
  }
}
main();
