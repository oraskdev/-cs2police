import { expect, test } from "@playwright/test";

/** One live tool per department, checked for an icon beside the H1. */
const SAMPLE_TOOLS: Record<string, string> = {
  "player-steam": "/vac-ban-checker",
  "aim-academy": "/reaction-time-test",
  "skin-intelligence": "/cs2-float-calculator",
  "performance-lab": "/cs2-economy-calculator",
  "config-studio": "/edpi-calculator",
  "map-academy": "/cs2-map-callouts",
  "hardware-lab": "/cs2-frame-time-calculator",
  "pro-zone": "/patch-tracker",
};
const DEPARTMENTS = Object.keys(SAMPLE_TOOLS);

test.describe("tool icons and departments", () => {
  test("/tools renders an icon inside every tool card and links every department", async ({ page }) => {
    await page.goto("/tools");
    const cards = page.locator("[data-tool-card]");
    expect(await cards.count()).toBeGreaterThanOrEqual(50);
    const withoutIcon = await cards.evaluateAll((els) => els.filter((e) => !e.querySelector("svg")).map((e) => e.getAttribute("data-tool-card")));
    expect(withoutIcon, `cards without an icon: ${withoutIcon.join(", ")}`).toEqual([]);
    // Icons are decorative: hidden from assistive tech, with the tool name as visible text.
    const exposed = await page.locator("[data-tool-card] svg:not([aria-hidden='true'])").count();
    expect(exposed).toBe(0);
    for (const d of DEPARTMENTS) {
      await expect(page.locator(`[data-dept-card="${d}"] svg`)).toHaveCount(1);
      await expect(page.locator(`main a[href="/tools/${d}"]`).first()).toBeVisible();
    }
  });

  test("department filter narrows the directory", async ({ page }) => {
    await page.goto("/tools", { waitUntil: "networkidle" });
    const btn = page.getByRole("group", { name: "Filter by department" }).getByRole("button", { name: "Aim Academy" });
    // Retry the click until the client component has hydrated.
    await expect(async () => { await btn.click(); await expect(btn).toHaveAttribute("aria-pressed", "true", { timeout: 1000 }); }).toPass();
    await expect(page.locator("#dept-aim-academy [data-tool-card]").first()).toBeVisible();
    await expect(page.locator("#dept-config-studio")).toHaveCount(0);
  });

  for (const [dept, path] of Object.entries(SAMPLE_TOOLS)) {
    test(`tool page ${path} (${dept}) shows an icon beside the H1 and links its department`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      const row = page.locator("[data-h1-row]");
      await expect(row.locator("h1")).toHaveCount(1);
      await expect(row.locator("svg")).toBeVisible();
      await expect(page.locator(`main a[href="/tools/${dept}"]`).first()).toBeVisible();
    });
  }

  for (const dept of DEPARTMENTS) {
    test(`department page /tools/${dept} has icon, H1, tool cards, FAQ and breadcrumb structured data`, async ({ page }) => {
      const res = await page.goto(`/tools/${dept}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("[data-h1-row] svg")).toBeVisible();
      expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(new RegExp(`/tools/${dept}$`));
      expect(await page.locator('meta[property="og:title"]').getAttribute("content")).toBeTruthy();
      expect(await page.locator("[data-tool-card]").count()).toBeGreaterThan(0);
      const types = await page.locator('script[type="application/ld+json"]').evaluateAll((s) => s.map((x) => JSON.parse(x.textContent ?? "{}")["@type"]));
      expect(types).toContain("FAQPage");
      expect(types).toContain("BreadcrumbList");
    });
  }

  test("unknown department is a 404", async ({ request }) => {
    expect((await request.get("/tools/not-a-department", { maxRedirects: 0 })).status()).toBe(404);
  });

  test("department pages are listed in the pages sitemap", async ({ request }) => {
    const xml = await (await request.get("/sitemaps/pages.xml")).text();
    for (const d of DEPARTMENTS) expect(xml).toContain(`/tools/${d}</loc>`);
  });

  for (const path of ["/tools", "/tools/config-studio"]) {
    test(`no horizontal overflow at 360px on ${path}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await ctx.close();
    });
  }
});
