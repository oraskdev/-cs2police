import { expect, test } from "@playwright/test";

const target = "76561197960287930";

test("report form is visible in the initial HTML before any client scripts run", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    await page.goto("/report-now");
    await expect(page.locator("#report-steam-profile")).toBeVisible();
    await expect(page.getByText("2. Choose what you saw", { exact: true })).toBeVisible();
    await expect(page.locator("#reporting-faq")).not.toBeInViewport();
  } finally {
    await page.close();
  }
});

test("profile links survive hydration and a slow result keeps the categories in place", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/lookup", async (route) => {
    await pending;
    await route.fulfill({ json: { ok: true, steamId: target, profile: {
      summary: { steamId: target, personaName: "Example player", visibility: 3, timeCreated: 1500000000 },
    } } });
  });
  await page.goto(`/report-now?id=${target}&reason=Abusive%20Communication`);
  const profile = page.locator("#report-steam-profile");
  await expect(profile).toHaveValue(target);
  await expect(page.locator("input[name=category]:checked")).toHaveCount(0);
  await page.getByRole("button", { name: "Check profile" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Check profile…" })).toBeVisible();
  const top = () => page.getByText("2. Choose what you saw", { exact: true }).evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const before = await top();
  release();
  await expect(page.getByText("Example player")).toBeVisible();
  expect(Math.abs((await top()) - before)).toBeLessThan(2);
  await page.evaluate(() => history.pushState(null, "", "/report-now?id=Sample%25Player&reason=Griefing"));
  await expect(profile).toHaveValue("Sample%Player");
  await expect(page.getByText("Example player")).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const [path, endpoint, action] of [
  ["/steam-profile-checker", "/api/lookup", "Check profile"],
  ["/vac-ban-checker", "/api/lookup", "Check VAC status"],
  ["/cs2-inventory-value", "/api/inventory", "Check inventory value"],
  ["/cs2-inventory-lookup", "/api/inventory", "Look up inventory"],
] as const) {
  test(`${path} reserves result space during a lookup and clears it on error`, async ({ page }) => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**" + endpoint, async (route) => {
      await pending;
      await route.fulfill({ status: 400, json: { error: "Example lookup error" } });
    });
    await page.goto(path);
    const submit = page.getByRole("button", { name: action, exact: true });
    const field = page.locator("main form input[placeholder*='steamcommunity']").first();
    await field.fill(target);
    const width = await submit.evaluate((button) => button.getBoundingClientRect().width);
    await submit.click();
    const loading = page.locator("main [role='status']").filter({ hasText: /Checking…|Reading inventory…/ });
    await expect(loading).toBeVisible();
    expect(await loading.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(192);
    expect(await submit.evaluate((button) => button.getBoundingClientRect().width)).toBe(width);
    release();
    await expect(page.getByText("Example lookup error")).toBeVisible();
    await expect(loading).toHaveCount(0);
    await expect(submit).toBeEnabled();
  });
}

test("the server status panel keeps the guide below the fold while data loads", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/steam/status", async (route) => {
    await pending;
    await route.fulfill({ json: {
      available: true,
      ts: new Date().toISOString(),
      status: { services: {}, matchmaking: null, datacenters: Array.from({ length: 20 }, (_, i) => ({
        name: "Example " + i, capacity: "normal", load: "low",
      })) },
    } });
  });
  await page.goto("/status", { waitUntil: "domcontentloaded" });
  const guide = page.locator("main article.prose-cs").first();
  await expect(page.getByText("Loading the latest status from Steam…")).toBeVisible();
  await expect(guide).toBeAttached();
  await expect(guide).not.toBeInViewport();
  release();
  await expect(page.getByRole("table", { name: "Valve datacenter capacity and load" })).toBeVisible();
  await expect(guide).not.toBeInViewport();
});
