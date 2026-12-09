import { expect, test } from "@playwright/test";

// Synthetic test account only. Requires the app running locally with ALLOW_TEST_LOGIN=1.
const CAROL = "76561198000037141";

async function login(request: import("@playwright/test").APIRequestContext, steamId: string) {
  const r = await request.post("/api/auth/test-login", { data: { steamId } });
  expect(r.status()).toBe(200);
}

test.describe("universal search", () => {
  test("Ctrl+K opens search, a typo finds the tool, Enter navigates, Esc closes and restores focus", async ({ page }) => {
    await page.goto("/");
    const button = page.getByTestId("site-search-button");
    await expect(button).toBeVisible();
    await page.locator("body").click({ position: { x: 5, y: 300 } });
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Search CS2Police" });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole("combobox");
    await expect(input).toBeFocused();
    // Suggestions while empty.
    await expect(dialog.getByRole("option").first()).toBeVisible();

    // Arrow keys move the active option (announced through aria-activedescendant).
    await input.fill("crosshar");
    await expect(dialog.getByRole("option").nth(1)).toBeVisible();
    await expect(dialog.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowDown");
    const second = dialog.getByRole("option").nth(1);
    await expect(second).toHaveAttribute("aria-selected", "true");
    await expect(input).toHaveAttribute("aria-activedescendant", (await second.getAttribute("id"))!);
    await page.keyboard.press("ArrowUp");
    await expect(dialog.getByRole("option").first()).toHaveAttribute("aria-selected", "true");

    await input.fill("vac ban chekc");
    const first = dialog.getByRole("option").first();
    await expect(first).toContainText("VAC Ban Checker");
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/vac-ban-checker$/);
    await expect(dialog).toBeHidden();

    // "/" opens it from anywhere; Esc closes and returns focus; recent search is offered and can be cleared.
    await button.focus();
    await page.keyboard.press("Escape");
    await page.locator("h1").click();
    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Recent searches" })).toContainText("vac ban chekc");
    await dialog.getByRole("button", { name: "Clear recent searches" }).click();
    await expect(dialog.getByRole("group", { name: "Recent searches" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await button.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
  });

  test("search button is visible on mobile and the no-JS /search page works and is noindex", async ({ browser, baseURL, request }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 375, height: 740 } });
    const page = await ctx.newPage();
    await page.goto("/");
    await page.getByTestId("site-search-button").click();
    await page.getByRole("combobox").fill("crosshar");
    await expect(page.getByRole("dialog").getByRole("option").first()).toContainText(/Crosshair/);
    await ctx.close();

    const res = await request.get("/search?q=edpi%20calculater");
    const html = await res.text();
    expect(html).toMatch(/<meta[^>]+name="robots"[^>]+noindex/);
    expect(html).toContain('href="/edpi-calculator"');
    const idx = await request.get("/search-index.json");
    expect(idx.status()).toBe(200);
    expect(idx.headers()["cache-control"]).toContain("public");
    const j = await idx.json();
    expect(j.docs.length).toBeGreaterThan(100);
  });
});

test.describe("favorites", () => {
  test("starring a tool anonymously shows it on /favorites with recents, reorder and clear", async ({ page }) => {
    await page.goto("/edpi-calculator");
    const star = page.getByRole("button", { name: "Favorite eDPI Calculator", exact: true });
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await page.goto("/vac-ban-checker");
    await page.getByRole("button", { name: "Favorite VAC Ban Checker", exact: true }).click();

    await page.goto("/favorites");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    const list = page.getByTestId("fav-list-tool");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list.getByRole("listitem").first()).toContainText("eDPI Calculator");
    await page.getByRole("button", { name: "Move VAC Ban Checker up" }).click();
    await expect(list.getByRole("listitem").first()).toContainText("VAC Ban Checker");
    await expect(page.getByRole("button", { name: "Move VAC Ban Checker down" })).toBeFocused();
    await expect(page.getByTestId("recent-tools")).toContainText("eDPI Calculator");
    await page.getByRole("button", { name: "Clear history" }).click();
    await expect(page.getByTestId("recent-tools")).toHaveCount(0);
    // Survives a reload (localStorage).
    await page.reload();
    await expect(list.getByRole("listitem").first()).toContainText("VAC Ban Checker");
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Clear all favorites" }).click();
    await expect(list).toHaveCount(0);
  });

  test("signing in merges browser favorites into the account without duplicates", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL });
    const page = await ctx.newPage();
    // Start from a clean account.
    await login(ctx.request, CAROL);
    await ctx.request.delete("/api/me/favorites", { headers: { Origin: baseURL! }, data: { all: true } });
    await ctx.request.post("/api/me/favorites", { headers: { Origin: baseURL! }, data: { kind: "tool", ref: "steamid-converter" } });
    await ctx.request.post("/api/auth/logout", { headers: { Origin: baseURL! } });

    await page.goto("/tools");
    await page.getByRole("button", { name: "Favorite eDPI Calculator", exact: true }).click();
    await page.getByRole("button", { name: "Favorite SteamID Converter", exact: true }).click();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("cs2p:favorites") || "[]").length)).toBe(2);

    await login(ctx.request, CAROL);
    await page.goto("/dashboard?tab=favorites");
    const list = page.getByTestId("fav-list-tool");
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await expect(list).toContainText("SteamID Converter");
    await expect(list).toContainText("eDPI Calculator");
    await expect.poll(() => page.evaluate(() => localStorage.getItem("cs2p:favorites"))).toBeNull();
    const api = await (await ctx.request.get("/api/me/favorites")).json();
    expect(api.favorites.map((f: { ref: string }) => f.ref)).toEqual(["steamid-converter", "edpi-calculator"]);
    // A cross-site write is refused.
    const x = await ctx.request.post("/api/me/favorites", { headers: { Origin: "https://evil.example" }, data: { kind: "tool", ref: "vac-ban-checker" } });
    expect(x.status()).toBe(403);
    await ctx.close();
  });
});
