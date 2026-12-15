import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

test("finance staff can identify the same player on enrollments and claims", async ({ page, baseURL }) => {
  test.skip(!process.env.DATABASE_URL, "Requires a local test database");
  const url = new URL(process.env.DATABASE_URL!);
  test.skip(!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.endsWith("_test") ||
    new URL(baseURL!).hostname !== "localhost", "Requires a local synthetic database and test login");
  const db = new PrismaClient();
  const steamId = "76561198880001124";
  const personaName = "Example player | CS2Police.com";
  const staffId = "reward-admin-" + crypto.randomUUID();
  const userId = "reward-player-" + crypto.randomUUID();
  const staffSteamId = "76561198880001123";
  const now = new Date();

  try {
    await db.user.create({ data: { id: staffId, steamId: staffSteamId, personaName: "Example staff", role: "ADMIN" } });
    await db.user.create({ data: {
      id: userId, steamId, personaName,
      nameReward: { create: {
        accountKey: userId, checkedAt: now, observation: "match", completedCycles: 1, progressMs: 91 * 3600000,
        claims: { create: { cycle: 1, earnedAt: now, requestedAt: now, tradeUrlEnc: "private-trade-data" } },
      } },
    } });
    const path = "/admin/name-rewards?view=";
    await page.goto(path + "all");
    await expect(page).toHaveURL(/\/admin\/login/);
    expect((await page.request.post("/api/auth/test-login", { data: { steamId: staffSteamId } })).ok()).toBe(true);
    await page.setViewportSize({ width: 360, height: 780 });
    for (const view of ["pending", "history", "all"]) {
      const response = await page.goto(path + view);
      expect(await response!.text()).not.toContain("private-trade-data");
      const card = page.locator("main section").filter({ hasText: steamId });
      await expect(card.getByRole("heading", { name: personaName })).toBeVisible();
      await expect(card.getByRole("link", { name: "View user" })).toHaveAttribute("href", "/admin/users/" + userId);
      await expect(card.getByRole("link", { name: /Steam profile/ })).toHaveAttribute("href", "https://steamcommunity.com/profiles/" + steamId);
      await expect(card).toContainText(view === "all" ? "91 / 168 hours" : "Pending delivery");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
    const member = page.locator("main section").filter({ hasText: steamId });
    await expect(member).toContainText("Tag verified");
    await expect(member).toContainText("Last check");
    await page.setViewportSize({ width: 1280, height: 900 });
    await member.getByRole("link", { name: "View user" }).click();
    await expect(page).toHaveURL(baseURL + "/admin/users/" + userId);
    await expect(page.locator("main")).toContainText(steamId);

    await db.user.update({ where: { id: staffId }, data: { role: "SUPPORT" } });
    const restricted = await page.request.get(path + "all");
    expect(await restricted.text()).not.toContain(steamId);
  } finally {
    await db.nameRewardMember.deleteMany({ where: { userId } });
    await db.user.deleteMany({ where: { id: { in: [userId, staffId] } } });
    await db.$disconnect();
  }
});
