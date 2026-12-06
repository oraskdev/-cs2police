import { expect, test } from "@playwright/test";
import { execSync } from "node:child_process";
import { authenticator } from "otplib";

// Local synthetic run only: uses the localhost-only test login and the development database.
const OWNER = process.env.OWNER_STEAM_ID ?? "76561197960287930";
const DB = process.env.DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police";
const sql = (q: string) => execSync(`psql "${DB}" -qAtc "${q.replace(/"/g, '\\"')}"`).toString().trim();

test.describe.serial("admin control centre", () => {
  test("owner must pass independent two-factor before any admin page renders; then every module loads", async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    sql(`update "User" set "totpSecretEnc"=null, "totpEnabledAt"=null where "steamId"='${OWNER}'; delete from "RateLimit" where key like 'totp:%'`);
    const ctx = await browser.newContext({ baseURL });
    expect((await ctx.request.post("/api/auth/test-login", { data: { steamId: OWNER } })).status()).toBe(200);
    const page = await ctx.newPage();

    // Gate: no admin data before 2FA; admin APIs refuse too.
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Two-factor verification" })).toBeVisible();
    await expect(page.locator("main")).not.toContainText("Suspended");
    expect((await ctx.request.get("/api/admin/users/export")).status()).toBeGreaterThanOrEqual(400);

    // Wrong code is rejected and audited; right code enrols.
    const setup = await (await ctx.request.get("/api/admin/mfa")).json();
    expect(setup.secret).toMatch(/^[A-Z2-7]{16,}$/);
    expect((await ctx.request.post("/api/admin/mfa", { headers: { Origin: baseURL! }, data: { code: "000000" } })).status()).toBe(400);
    expect((await ctx.request.post("/api/admin/mfa", { headers: { Origin: baseURL! }, data: { code: authenticator.generate(setup.secret) } })).status()).toBe(200);
    // The secret is never served again once enabled.
    expect((await (await ctx.request.get("/api/admin/mfa")).json()).secret).toBeUndefined();

    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
    for (const p of ["/admin", "/admin/users", "/admin/users/metrics", "/admin/staff", "/admin/support", "/admin/cases", "/admin/abuse", "/admin/monitoring", "/admin/finance", "/admin/finance/orders", "/admin/finance/webhooks", "/admin/analytics", "/admin/analytics/pages", "/admin/seo", "/admin/growth", "/admin/content", "/admin/content/new", "/admin/content/redirects", "/admin/content/feed", "/admin/social", "/admin/tools", "/admin/jobs", "/admin/system", "/admin/settings", "/admin/audit", "/admin/search?q=7656"]) {
      const r = await page.goto(p);
      expect(r!.status(), p).toBe(200);
      await expect(page.locator("h1").first(), p).toBeVisible();
      await expect(page.getByRole("heading", { name: "Two-factor verification" }), p).toHaveCount(0);
      expect(r!.headers()["x-robots-tag"] ?? "", p).toContain("noindex");
    }
    expect(errors, errors.join("\n")).toEqual([]);

    // A sensitive, audited action end-to-end: change a setting (owner + fresh 2FA), then see it in the audit log.
    const put = await ctx.request.put("/api/admin/settings/limit.watchlist_max", { headers: { Origin: baseURL! }, data: { value: 11, reason: "e2e settings change" } });
    expect(put.status(), await put.text()).toBe(200);
    await page.goto("/admin/audit");
    await expect(page.locator("main")).toContainText("e2e settings change");
    await ctx.request.put("/api/admin/settings/limit.watchlist_max", { headers: { Origin: baseURL! }, data: { value: 10, reason: "e2e settings restore" } });
    await ctx.close();
  });

  test("a non-staff user gets no admin page and no admin API", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL });
    await ctx.request.post("/api/auth/test-login", { data: { steamId: "76561198000037103" } });
    for (const p of ["/admin", "/admin/users", "/admin/finance", "/admin/settings"]) {
      const r = await ctx.request.get(p, { maxRedirects: 0 });
      expect(r.status(), p).not.toBe(200);
    }
    for (const p of ["/api/admin/users/export", "/api/admin/audit/export", "/api/admin/analytics/realtime", "/api/admin/system/health"]) expect([401, 403, 404]).toContain((await ctx.request.get(p)).status());
    const w = await ctx.request.put("/api/admin/settings/flag.premium_checkout", { headers: { Origin: baseURL! }, data: { value: true, reason: "attempted escalation" } });
    expect([401, 403, 404]).toContain(w.status());
    await ctx.close();
  });
});
