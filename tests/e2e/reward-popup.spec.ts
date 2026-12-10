import { chromium, expect, test } from "@playwright/test";
import path from "node:path";

test("Chrome popup reads the signed-in member's reward summary and opens the full dashboard", async () => {
  const extension = path.resolve("extension");
  const ctx = await chromium.launchPersistentContext("", {
    channel: "chromium", headless: true,
    args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
  });
  try {
    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
    const popup = "chrome-extension://" + new URL(worker.url()).host + "/popup.html";
    const connection = "test-session." + "a".repeat(64);
    await ctx.route("https://cs2police.com/chrome-extension/connect", route => route.fulfill({
      contentType: "text/html", body: '<p id="cs2p-connect-status">Connecting</p>',
    }));
    await ctx.route("https://cs2police.com/api/name-rewards/connection", route => route.fulfill({
      contentType: "application/json", body: JSON.stringify({ connection }),
    }));
    await ctx.route("https://cs2police.com/api/name-rewards", async route => {
      const authenticated = (await route.request().allHeaders()).authorization === "Bearer " + connection;
      await route.fulfill({ status: authenticated ? 200 : 401, contentType: "application/json", body: JSON.stringify(authenticated ? {
        name: "QA member", open: false, reward: { state: "earning", hours: 45, pendingCents: 45, availableCents: 0, checkedAt: new Date().toISOString(), observation: "match" },
      } : { error: "Sign in" }) });
    });
    const page = await ctx.newPage();
    await page.goto(popup);
    await expect(page.getByRole("link", { name: "Open my dashboard" })).toBeVisible();
    const site = await ctx.newPage();
    await site.goto("https://cs2police.com/chrome-extension/connect");
    await expect(site.getByText("Your rewards are connected.", { exact: false })).toBeVisible();
    await site.close();
    await page.reload();
    await expect(page.getByText("45/168 verified hours · $0.45 pending · $0.00 redeemable")).toBeVisible();
    await expect(page.getByRole("link", { name: "Full dashboard" })).toHaveAttribute("href", "https://cs2police.com/dashboard");
  } finally { await ctx.close(); }
});
