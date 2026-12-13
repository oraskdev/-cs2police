import { expect, test } from "@playwright/test";

test("viewer opens a catalog finish, compares grades and changes the inspect link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cs2-skin-viewer#skin=ak-47-redline", { waitUntil: "domcontentloaded" });
  const search = page.locator("#finish-search");
  await expect(search).toBeVisible();
  const market = page.locator('a[href*="steamcommunity.com/market/listings/730/"]');
  await expect(market).toHaveAttribute("href", /Redline.*Minimal%20Wear/);
  await expect(page.getByRole("button", { name: "Factory New", exact: true })).toHaveCount(0);
  const inspect = page.locator('a[href^="steam://rungame/730/"]');
  const original = await inspect.getAttribute("href");
  await page.getByRole("button", { name: "A / B · Compare" }).click();
  await page.getByRole("button", { name: "Battle-Scarred", exact: true }).click();
  await expect(inspect).not.toHaveAttribute("href", original!);
  await expect(market).toHaveAttribute("href", /Battle-Scarred/);
  await page.getByRole("button", { name: "× Compare" }).click();
  await search.fill("karambit doppler");
  await page.getByRole("button", { name: /Karambit .* Doppler/ }).first().click();
  await page.getByRole("button", { name: "Ruby", exact: true }).click();
  const ruby = await inspect.getAttribute("href");
  await page.getByRole("button", { name: "Sapphire", exact: true }).click();
  await expect(inspect).not.toHaveAttribute("href", ruby!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
