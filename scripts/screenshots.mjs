// Captures the documented screenshot set. Usage: node scripts/screenshots.mjs [origin] [outDir]
// Signed-in shots use the local-only test login, so they only work against http://localhost.
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { authenticator } from "otplib";

const origin = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3] ?? "docs/screenshots";
mkdirSync(out, { recursive: true });
const local = "/opt/pw-browsers/chromium";
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || (existsSync(local) ? local : undefined) });
const widths = [360, 390, 768, 1024, 1440];
const shot = async (ctx, path, name, opts = {}) => {
  const p = await ctx.newPage();
  await p.goto(origin + path, { waitUntil: "load" });
  await p.waitForTimeout(900);
  if (opts.prep) await opts.prep(p);
  await p.screenshot({ path: `${out}/${name}.png`, fullPage: opts.full ?? false });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await p.close();
  return overflow;
};
const report = [];
for (const w of widths) {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 700 ? 800 : 900 }, deviceScaleFactor: w < 700 ? 2 : 1 });
  for (const [path, name] of [["/", "home"], ["/tools", "tools"], ["/report-cs2-player", "report"], ["/cs2-crosshair-generator", "crosshair"], ["/guides/how-to-report-a-cheater-in-cs2", "guide"], ["/commands", "commands"], ["/maps/mirage", "map"]]) {
    const o = await shot(ctx, path, `${name}-${w}`, { full: name === "home" && (w === 1440 || w === 390) });
    report.push({ page: path, width: w, horizontalOverflowPx: Math.max(0, o) });
  }
  await ctx.close();
}
if (origin.startsWith("http://localhost")) {
  for (const [w, tag] of [[1440, "desktop"], [390, "mobile"]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: w < 700 ? 2 : 1, baseURL: origin });
    const r = await ctx.request.post("/api/auth/test-login", { data: { steamId: process.env.OWNER_STEAM_ID ?? "76561197960287930" } });
    if (r.ok()) {
      // Complete staff two-factor first so admin screenshots show the real admin, never the enrolment secret.
      // Local development database only: the owner's enrolment is reset, then enrolled with a throwaway secret.
      execSync(`psql "${process.env.DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police"}" -qc "update \\"User\\" set \\"totpSecretEnc\\"=null, \\"totpEnabledAt\\"=null where role='OWNER'; delete from \\"RateLimit\\" where key like 'totp:%'"`);
      const m = await (await ctx.request.get("/api/admin/mfa")).json();
      if (m.secret) await ctx.request.post("/api/admin/mfa", { data: { code: authenticator.generate(m.secret) }, headers: { Origin: origin } });
      for (const [path, name] of [["/dashboard", "dashboard"], ["/dashboard?tab=cases", "dashboard-cases"], ["/lookup/76561197960287930", "profile-result"], ["/checkout", "checkout"], ["/admin", "admin"], ["/admin/tools", "admin-tools"], ["/admin/users", "admin-users"], ["/admin/finance", "admin-finance"], ["/admin/analytics", "admin-analytics"], ["/admin/content", "admin-content"], ["/admin/jobs", "admin-jobs"], ["/admin/settings", "admin-settings"], ["/admin/audit", "admin-audit"]]) {
        const o = await shot(ctx, path, `${name}-${tag}`);
        report.push({ page: path, width: w, horizontalOverflowPx: Math.max(0, o) });
      }
    }
    await ctx.close();
  }
}
await b.close();
console.log(JSON.stringify(report.filter((r) => r.horizontalOverflowPx > 0)), "pages checked:", report.length);
