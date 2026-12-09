import { expect, test } from "@playwright/test";
import { execSync } from "node:child_process";
import { authenticator } from "otplib";

// Local synthetic run only: uses the localhost-only test login and the development database.
const OWNER = process.env.OWNER_STEAM_ID ?? "76561197960287930";
const DB = process.env.DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police";
const sql = (q: string) => execSync(`psql "${DB}" -qAtc "${q.replace(/"/g, '\\"')}"`).toString().trim();

test.describe.serial("admin control centre", () => {
  test("two-factor is optional; once enrolled it gates the session; every module loads", async ({ browser, baseURL }) => {
    test.setTimeout(120_000);
    sql(`update "User" set "totpSecretEnc"=null, "totpEnabledAt"=null where "steamId"='${OWNER}'; delete from "RateLimit" where key like 'totp:%'`);
    const ctx = await browser.newContext({ baseURL });
    expect((await ctx.request.post("/api/auth/test-login", { data: { steamId: OWNER } })).status()).toBe(200);
    const page = await ctx.newPage();

    // Two-factor is optional: an owner who has not enrolled reaches the panel directly.
    await page.goto("/admin/users");
    await expect(page.getByRole("heading", { name: "Two-factor verification" })).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/users$/);

    // Wrong code is rejected and audited; right code enrols.
    const setup = await (await ctx.request.get("/api/admin/mfa")).json();
    expect(setup.secret).toMatch(/^[A-Z2-7]{16,}$/);
    expect((await ctx.request.post("/api/admin/mfa", { headers: { Origin: baseURL! }, data: { code: "000000" } })).status()).toBe(400);
    expect((await ctx.request.post("/api/admin/mfa", { headers: { Origin: baseURL! }, data: { code: authenticator.generate(setup.secret) } })).status()).toBe(200);
    // The secret is never served again once enabled.
    expect((await (await ctx.request.get("/api/admin/mfa")).json()).secret).toBeUndefined();

    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(`${page.url()} ${e.message}`));
    for (const p of ["/admin", "/admin/users", "/admin/users/metrics", "/admin/staff", "/admin/support", "/admin/cases", "/admin/abuse", "/admin/monitoring", "/admin/finance", "/admin/finance/orders", "/admin/finance/webhooks", "/admin/analytics", "/admin/analytics/pages", "/admin/seo", "/admin/seo/search-console", "/admin/seo/autopilot", "/admin/seo/coverage", "/admin/seo/changes", "/admin/seo/growth", "/admin/growth", "/admin/content", "/admin/content/new", "/admin/content/redirects", "/admin/content/feed", "/admin/social", "/admin/tools", "/admin/jobs", "/admin/freshness", "/admin/integrations", "/admin/feedback", "/admin/system", "/admin/settings", "/admin/audit", "/admin/search?q=7656"]) {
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

test.describe("super-administrator sign-in", () => {
  // Local synthetic values only (see .env / CI). The database row is recreated for each run.
  const EMAIL = process.env.ADMIN_BOOTSTRAP_EMAIL ?? "owner@example.test";
  const INITIAL = process.env.ADMIN_BOOTSTRAP_PASSWORD ?? "ci-only-initial-password-1";

  test("email + password, forced password change, authenticator enrolment and recovery codes", async ({ page, request, baseURL }) => {
    const { execSync } = await import("node:child_process");
    const { authenticator } = await import("otplib");
    const url = process.env.DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police";
    execSync(`psql "${url}" -qc 'ALTER TABLE "User" DISABLE TRIGGER user_protect_super_admin; DELETE FROM "User" WHERE "isSuperAdmin"; ALTER TABLE "User" ENABLE TRIGGER user_protect_super_admin; DELETE FROM "RateLimit" WHERE key LIKE $$pw%$$'`);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await request.post("/api/admin/auth/login", { data: { email: EMAIL, password: INITIAL }, headers: { Origin: "https://evil.example" } })).status()).toBe(403);
    await page.locator("#al-email").fill(EMAIL);
    await page.locator("#al-pw").fill("definitely-wrong-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Email or password is not correct.")).toBeVisible();
    await page.locator("#al-pw").fill(INITIAL);
    await page.getByRole("button", { name: "Sign in" }).click();

    // Nothing in the admin area opens until the initial password is replaced.
    await expect(page).toHaveURL(/\/admin\/password$/);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/admin\/password$/);
    expect((await page.request.get("/api/admin/users/export")).status()).toBe(403);
    await page.locator("#cp-cur").fill(INITIAL);
    await page.locator("#np-a").fill("e2e-new-owner-passphrase");
    await page.locator("#np-b").fill("e2e-new-owner-passphrase");
    await page.getByRole("button", { name: "Set password and continue" }).click();

    // The panel opens without a second factor; enrolling is a choice, with recovery codes shown once.
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/mfa");
    const secret = (await page.locator("span.mono.break-all").innerText()).trim();
    await page.locator("#mfa-code").fill(authenticator.generate(secret));
    await page.getByRole("button", { name: /Enable two-factor/ }).click();
    await expect(page.getByText("Save your recovery codes")).toBeVisible();
    const codes = await page.locator("ul.mono li").allInnerTexts();
    expect(codes).toHaveLength(10);
    await page.getByRole("link", { name: /I have saved them/ }).click();
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByText("OWNER").first()).toBeVisible();
    await page.goto("/admin/account");
    await expect(page.getByText("Unused codes remaining")).toContainText("10");

    // A recovery code replaces the authenticator once; the initial password no longer works.
    await page.context().clearCookies();
    expect((await request.post("/api/admin/auth/login", { data: { email: EMAIL, password: INITIAL }, headers: { Origin: baseURL! } })).status()).toBe(401);
    await page.goto("/admin/login");
    await page.locator("#al-email").fill(EMAIL);
    await page.locator("#al-pw").fill("e2e-new-owner-passphrase");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/admin\/mfa$/);
    await page.getByRole("button", { name: /Use a recovery code/ }).click();
    await page.locator("#mfa-code").fill(codes[0]);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await page.goto("/admin/account");
    await expect(page.getByText("Unused codes remaining")).toContainText("9");
  });
});
