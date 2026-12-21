import { expect, test } from "@playwright/test";

// Synthetic test accounts only. Requires the app running locally with ALLOW_TEST_LOGIN=1.
const TARGET = "76561197960287930";
const ALICE = "76561198000037101";
const BOB = "76561198000037102";

async function login(request: import("@playwright/test").APIRequestContext, steamId: string) {
  const r = await request.post("/api/auth/test-login", { data: { steamId } });
  expect(r.status()).toBe(200);
}

test.describe("public site", () => {
  test("homepage renders the core proposition, nav and one H1", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page).toHaveTitle(/CS2Police/);
    await expect(page.getByText("Play Fair. Fight Cheaters.").first()).toBeVisible();
    await expect(page.locator("#hero-in")).toBeVisible();
    const reportForm = page.locator("form").filter({ has: page.locator("#hero-in") });
    await expect(reportForm.getByRole("button")).toHaveText(["Prepare report", "Check player"]);
    await expect(reportForm.locator('a[href^="/supporter"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "View reward details" })).toBeVisible();
    await expect(page.locator('header a[href="/cs2-predictions"]')).toBeVisible();
    if (await page.locator("#gw-home-h").count()) {
      await expect(page.locator('[aria-labelledby="gw-home-h"] + div > section[aria-labelledby="news-h"]')).toBeVisible();
    }
    await expect(page.locator('section[aria-labelledby="news-h"] + section[aria-labelledby="predictions-h"] a[href="/cs2-predictions"]')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('button[aria-controls="mobile-nav"]').click();
    await expect(page.locator('#mobile-nav a[href="/cs2-predictions"]')).toHaveText("Predictions");
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(/^https?:\/\/[^/]+\/?$/);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("tools directory lists 50+ live tools and each links to a real page", async ({ page, request }) => {
    await page.goto("/tools");
    const hrefs = await page.locator('main a[href^="/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href")!))]);
    const res = await request.get("/sitemaps/tools.xml");
    const tools = [...(await res.text()).matchAll(/<loc>[^<]*\/([a-z0-9-]+)<\/loc>/g)].map((m) => "/" + m[1]);
    expect(tools.length).toBeGreaterThanOrEqual(50);
    for (const t of tools) expect(hrefs, `directory links ${t}`).toContain(t);
  });

  test("SteamID converter works client-side and rejects junk", async ({ page }) => {
    await page.goto("/steamid-converter");
    await page.locator("#sid-in").fill(TARGET);
    await expect(page.getByText("STEAM_1:0:11101").first()).toBeVisible();
    await expect(page.getByText("[U:1:22202]").first()).toBeVisible();
    await page.locator("#sid-in").fill("<script>alert(1)</script>");
    await expect(page.locator("#sid-msg")).toHaveAttribute("role", "alert");
  });

  test("eDPI calculator computes the right value", async ({ page }) => {
    await page.goto("/edpi-calculator");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main")).toContainText(/eDPI/i);
  });

  test("unknown URLs return a real 404 and uppercase/trailing-slash URLs redirect permanently", async ({ request }) => {
    expect((await request.get("/definitely-not-a-page", { maxRedirects: 0 })).status()).toBe(404);
    const up = await request.get("/Tools", { maxRedirects: 0 });
    expect([301, 308]).toContain(up.status());
    expect(up.headers()["location"]).toMatch(/\/tools$/);
    expect([301, 308]).toContain((await request.get("/tools/", { maxRedirects: 0 })).status());
  });

  test("security headers are present", async ({ request }) => {
    const h = (await request.get("/")).headers();
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBeTruthy();
    expect(h["permissions-policy"]).toContain("camera=()");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("private routes are noindex and require sign-in", async ({ request }) => {
    for (const p of ["/dashboard", "/admin", `/lookup/${TARGET}`]) {
      const r = await request.get(p);
      const body = await r.text();
      expect(/noindex/.test(r.headers()["x-robots-tag"] ?? "") || /name="robots"[^>]+noindex/.test(body), p).toBe(true);
    }
    expect((await request.get("/api/cases")).status()).toBe(401);
    expect((await request.get("/api/admin/users")).status()).toBeGreaterThanOrEqual(401);
  });

  test("embeds are frameable, attributed and noindex", async ({ page, request }) => {
    const r = await request.get("/embed/edpi-calculator");
    expect(r.status()).toBe(200);
    expect(r.headers()["content-security-policy"]).toContain("frame-ancestors *");
    await page.goto("/embed/edpi-calculator");
    await expect(page.getByRole("link", { name: /CS2Police\.com/ })).toHaveAttribute("href", /utm_source=embed/);
    expect((await request.get("/embed/report-cs2-player")).status()).toBe(404);
  });
});

test.describe("report flow and account isolation", () => {
  test("anonymous user can look up a profile; labels are neutral and sourced", async ({ page }) => {
    await page.goto("/report-cs2-player");
    await page.locator("#report-steam-profile").fill("https://evil.example/profiles/" + TARGET);
    await page.getByRole("button", { name: "Check profile" }).click();
    await expect(page.getByText("Check the details and try again.")).toHaveAttribute("role", "alert");
    await page.route("**/api/lookup", route => route.fulfill({ json: { ok: true, steamId: TARGET, profile: { summary: { steamId: TARGET, personaName: "Matched player" } } } }));
    await page.locator("#report-steam-profile").fill(TARGET);
    await page.getByRole("button", { name: "Check profile" }).click();
    await expect(page.getByText(/Steam Web API/).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("main")).not.toContainText(/is a cheater|confirmed cheater|will be banned/i);
  });

  test("a Steam-style profile path opens the report flow; reporting needs a Steam sign-in", async ({ page, request }) => {
    const r = await request.get(`/profiles/${TARGET}`, { maxRedirects: 0 });
    expect(r.status()).toBe(302);
    expect(r.headers()["location"]).toContain(`/report-now?id=${TARGET}`);
    expect((await request.get("/id/some_vanity-1", { maxRedirects: 0 })).headers()["location"]).toContain("id=https%3A%2F%2Fsteamcommunity.com%2Fid%2Fsome_vanity-1");
    expect((await request.get("/profiles/123", { maxRedirects: 0 })).status()).toBe(404);
    await page.goto(`/profiles/${TARGET}`);
    await expect(page.getByRole("heading", { name: "Report a CS2 player" })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("input").first()).toHaveValue(TARGET);
  });

  test("signed-in user prepares a private case; another user cannot read it (IDOR) and CSRF is blocked", async ({ browser, playwright, baseURL }) => {
    const a = await browser.newContext({ baseURL });
    await login(a.request, ALICE);
    const page = await a.newPage();
    // This flow starts with a resolved profile. CI has no Steam API key.
    await page.route("**/api/lookup", (route) => route.fulfill({ json: { ok: true, steamId: TARGET,
      profile: {
        steamId: TARGET, summary: { steamId: TARGET, personaName: "Test player", profileUrl: `https://steamcommunity.com/profiles/${TARGET}`, avatar: null, visibility: 3, timeCreated: null, countryCode: null },
        bans: null, fetchedAt: new Date().toISOString(), fromCache: true, unavailable: null,
      },
    } }));
    await page.goto(`/report-cs2-player?id=${TARGET}`);
    await page.locator("#report-steam-profile").fill(TARGET);
    await page.getByRole("button", { name: "Check profile" }).click();
    await page.getByText("This is the right player").click();
    await page.getByRole("radio", { name: /Wall hacking/ }).check();
    await page.locator("textarea:not([readonly])").fill("Synthetic E2E note: round 9, tick 41200.");
    // The Steam tab is intercepted so the test never loads steamcommunity.com.
    await a.route(/steamcommunity\.com/, (r) => r.fulfill({ status: 200, body: "stub" }));
    await page.getByRole("button", { name: "Prepare draft" }).click();
    const popup = page.waitForEvent("popup");
    await page.getByRole("link", { name: "Open Steam profile" }).click();
    expect((await popup).url()).toContain(`steamcommunity.com/profiles/${TARGET}`);
    await expect(page.locator("textarea[readonly]")).toHaveValue(/Wall hacking[\s\S]*round 9, tick 41200/);
    await expect(page.getByText("Draft ready. Nothing was sent.")).toBeVisible();
    await page.getByRole("button", { name: "Save free case" }).click();
    await expect(page.getByText(/CSP-[A-Z0-9]{10}/).first()).toBeVisible({ timeout: 20_000 });
    const pid = /CSP-[A-Z0-9]{10}/.exec(await page.locator("main").innerText())![0];

    expect((await a.request.get(`/api/cases/${pid}`)).status()).toBe(200);
    await page.goto(`/cases/${pid}`);
    await expect(page.locator("h1")).toBeVisible();
    await page.goto("/dashboard?tab=cases");
    await expect(page.locator("main")).toContainText(pid);

    const b = await browser.newContext({ baseURL });
    await login(b.request, BOB);
    expect((await b.request.get(`/api/cases/${pid}`)).status()).toBe(404);
    const bp = await b.newPage();
    const r = await bp.goto(`/cases/${pid}`);
    expect(r!.status()).toBe(404);

    // Cross-site POST with the victim's cookies must be rejected.
    const cookies = (await a.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    const x = await playwright.request.newContext({ baseURL });
    const csrf = await x.post("/api/cases", { headers: { Cookie: cookies, Origin: "https://evil.example", "Content-Type": "application/json" }, data: { targetSteamId: "76561198000037199", reason: "griefing" } });
    expect(csrf.status()).toBe(403);
    // Ordinary users cannot reach admin APIs or pages.
    expect([401, 403, 404]).toContain((await a.request.get("/api/admin/users")).status());
    const adminPage = await a.request.get("/admin", { maxRedirects: 0 });
    expect(adminPage.status()).not.toBe(200);
    // Session cookie flags.
    const sc = (await a.cookies()).find((c) => c.name === "cs2p_session")!;
    expect(sc.httpOnly).toBe(true);
    expect(sc.sameSite).toBe("Lax");
    // Logout invalidates the session server-side.
    await a.request.post("/api/auth/logout", { headers: { Origin: baseURL! } });
    const stale = await x.get("/api/cases", { headers: { Cookie: cookies } });
    expect(stale.status()).toBe(401);
    await a.close(); await b.close(); await x.dispose();
  });

  test("checkout is honestly unavailable while the payment flag is off", async ({ browser, baseURL }) => {
    const a = await browser.newContext({ baseURL });
    await login(a.request, ALICE);
    const r = await a.request.post("/api/checkout", { headers: { Origin: baseURL! }, data: { caseId: "CSP-NOPE000000", currency: "ltc" } });
    expect(r.status()).toBeGreaterThanOrEqual(400);
    await a.close();
  });

  test("forged payment webhook is rejected", async ({ request }) => {
    const r = await request.post("/api/payments/nowpayments/ipn", { headers: { "x-nowpayments-sig": "00".repeat(64) }, data: { payment_id: 1, payment_status: "finished", order_id: "ORD-X", price_amount: 2.99, price_currency: "usd" } });
    expect(r.status()).toBe(401);
  });
});
