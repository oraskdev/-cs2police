import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Synthetic test account only. Requires the production build running locally with ALLOW_TEST_LOGIN=1.
const USER = "76561198000077161";

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

test.describe("PWA update prompt", () => {
  test("a new service worker waits, the prompt appears, Reload activates it and reloads once", async ({ page }) => {
    // Browsers fetch service-worker updates outside Playwright's request routing, so a "new deploy" is simulated by
    // changing the served file itself (the local production server reads public/ from disk) and restoring it after.
    const file = path.join(__dirname, "../../public/sw.js");
    const original = readFileSync(file, "utf8");
    // Opt in to service-worker registration on http://localhost (production build only).
    await page.addInitScript(() => { try { localStorage.setItem("cs2p:sw-localhost", "1"); } catch {} });
    try {
      await page.goto("/about");
      await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active, null, { timeout: 15_000 });
      // First install claims the page; it is not an "update", so no prompt.
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });
      await expect(page.getByTestId("sw-update")).toHaveCount(0);

      writeFileSync(file, `${original}\n// e2e: simulated next deploy\n`);
      await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())!.update(); });
      const toast = page.getByTestId("sw-update");
      await expect(toast).toBeVisible({ timeout: 15_000 });
      await expect(toast).toContainText("A new version of CS2Police is available");
      // The new worker is waiting, not active yet: it never takes over by itself.
      expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting)).toBe(true);

      await page.evaluate(() => { (window as unknown as { __marker: number }).__marker = 1; });
      await Promise.all([page.waitForEvent("load"), toast.getByRole("button", { name: "Reload" }).click()]);
      // The page reloaded (marker gone) and the new worker controls it with nothing left waiting.
      expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBeUndefined();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 10_000 });
      expect(await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { waiting: !!r?.waiting, active: !!r?.active }; })).toEqual({ waiting: false, active: true });
      await expect(page.getByTestId("sw-update")).toHaveCount(0);
      // Versioned caches only, and no private page was cached.
      const keys = await page.evaluate(async () => caches.keys());
      expect(keys.every((k) => /^cs2p-(static|pages)-v3$/.test(k))).toBe(true);
      const cached = await page.evaluate(async () => { const out: string[] = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) out.push(new URL(r.url).pathname); return out; });
      expect(cached.filter((p) => /^\/(dashboard|api|admin|unsubscribe)/.test(p))).toEqual([]);
      await page.evaluate(() => navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))));
    } finally {
      writeFileSync(file, original);
    }
  });
});

test.describe("notification settings", () => {
  for (const width of [390, 1280]) {
    test(`settings page works at ${width}px`, async ({ page, request }) => {
      const errors = watchErrors(page);
      await page.setViewportSize({ width, height: 900 });
      const r = await page.request.post("/api/auth/test-login", { data: { steamId: USER } });
      expect(r.status()).toBe(200);
      void request;
      // Start from defaults so each viewport run changes something (Origin header for the same-origin check).
      const origin = process.env.E2E_ORIGIN ?? "http://localhost:3000";
      const reset = await page.request.put("/api/notifications/prefs", { headers: { origin }, data: { timezone: "UTC", channels: { inApp: true, email: false, push: false }, topics: { daily_briefing: { inApp: false, email: false, push: false }, training_reminder: { inApp: false, email: false, push: false } }, briefingHour: 8, briefingSubjects: ["updates"], trainingTime: "18:00", matchLeadMinutes: 30 } });
      expect(reset.status()).toBe(200);
      const res = await page.goto("/dashboard?tab=notifications");
      expect(res?.status()).toBe(200);
      expect(res?.headers()["x-robots-tag"]).toContain("noindex");
      const form = page.getByTestId("notification-prefs");
      await expect(form).toBeVisible();
      await expect(form.locator('[data-topic="daily_briefing"]')).toBeVisible();
      // No horizontal overflow.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      // Email cannot be switched on without a verified address.
      await expect(form.getByRole("checkbox", { name: /^Email/ }).first()).toBeDisabled();
      // Turn on the in-app daily briefing and the training reminder, change the time, save.
      await form.locator('[data-topic="daily_briefing"]').getByRole("checkbox", { name: "In-app" }).check();
      await form.locator('[data-topic="training_reminder"]').getByRole("checkbox", { name: "In-app" }).check();
      await form.locator('input[type="time"]').fill("19:30");
      await form.getByRole("button", { name: "Save notification settings" }).click();
      await expect(form.getByText("Notification settings saved.")).toBeVisible();
      const saved = await (await page.request.get("/api/notifications/prefs")).json();
      expect(saved.prefs.topics.daily_briefing.inApp).toBe(true);
      expect(saved.prefs.trainingTime).toBe("19:30");
      await page.screenshot({ path: `test-results/notifications-${width}.png`, fullPage: true });
      expect(errors).toEqual([]);
    });
  }

  test("one-click unsubscribe page works without signing in", async ({ page, browser }) => {
    const login = await page.request.post("/api/auth/test-login", { data: { steamId: USER } });
    const { id } = await login.json();
    // Sign with the same secret the server under test uses: its environment, else the local .env, else the dev default.
    const fromDotEnv = (() => { try { return /^SESSION_SECRET=(.*)$/m.exec(readFileSync(".env", "utf8"))?.[1]?.trim().replace(/^["']|["']$/g, ""); } catch { return undefined; } })();
    const secret = process.env.SESSION_SECRET || fromDotEnv || "dev-only-session-secret-not-for-production-use";
    const sig = createHmac("sha256", `${secret}:unsubscribe`).update(`unsub|v1|${id}|daily_briefing`).digest("hex").slice(0, 32);
    const anon = await browser.newContext();
    const p = await anon.newPage();
    const res = await p.goto(`/unsubscribe?t=v1.${id}.daily_briefing.${sig}`);
    expect(res?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(p.getByTestId("unsubscribe")).toContainText("You are unsubscribed from Daily CS2 briefing emails");
    await p.getByRole("button", { name: "Undo" }).click();
    await expect(p.getByTestId("unsubscribe")).toContainText("switched back on");
    const bad = await p.goto(`/unsubscribe?t=v1.${id}.daily_briefing.${"0".repeat(32)}`);
    expect(bad?.status()).toBe(200);
    await expect(p.getByText("This unsubscribe link is not valid")).toBeVisible();
    await anon.close();
  });
});
