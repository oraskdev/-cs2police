import { expect, test, type Page } from "@playwright/test";

// Synthetic test account only. Requires the app running locally with ALLOW_TEST_LOGIN=1.
const TRAINEE = "76561198000037161";

async function login(request: import("@playwright/test").APIRequestContext, steamId: string) {
  const r = await request.post("/api/auth/test-login", { data: { steamId } });
  expect(r.status()).toBe(200);
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

/** Plays today's callout challenge from the hub to the result screen, answering every question. */
async function playCalloutChallenge(page: Page) {
  await page.goto("/training");
  const card = page.getByTestId("challenge-callouts");
  await expect(card).toBeVisible();
  await card.getByRole("link", { name: /start|play again/i }).click();
  await expect(page).toHaveURL(/\/cs2-callout-trainer\?map=[a-z0-9]+&n=10/);
  await page.getByRole("button", { name: "Start quiz" }).click();
  for (let i = 0; i < 10; i++) {
    // Answer at a human pace: the server refuses quizzes finished faster than 400 ms per question.
    await page.waitForTimeout(450);
    await page.locator('[role="group"] button').first().click();
    await page.getByRole("button", { name: i === 9 ? "See result" : "Next question" }).click();
  }
  await expect(page.getByText("quiz complete")).toBeVisible();
}

test.describe("training academy", () => {
  test("/training loads with one H1, today's four challenges and progress", async ({ page }) => {
    const errors = watchErrors(page);
    const res = await page.goto("/training");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText("CS2 Training Academy");
    for (const id of ["reaction", "aim", "callouts", "recoil"]) await expect(page.getByTestId(`challenge-${id}`)).toBeVisible();
    await expect(page.getByTestId("training-overview")).toBeVisible();
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(/\/training$/);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("a daily challenge can be played to completion anonymously and is stored in the browser", async ({ page }) => {
    const errors = watchErrors(page);
    await playCalloutChallenge(page);
    await expect(page.getByTestId("training-save-note")).toContainText("Saved in this browser only");
    await page.goto("/training");
    await expect(page.getByTestId("challenge-callouts")).toHaveAttribute("data-done", "yes");
    await expect(page.getByTestId("daily-count")).toContainText("1 of 4");
    const stored = await page.evaluate(() => localStorage.getItem("cs2p:training-history"));
    expect(JSON.parse(stored!).records).toHaveLength(1);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("a signed-in result is saved to the account", async ({ page }) => {
    await login(page.request, TRAINEE);
    const before = (await (await page.request.get("/api/training/results")).json()).records.length as number;
    await playCalloutChallenge(page);
    await expect(page.getByTestId("training-save-note")).toContainText("Saved to your account");
    const after = await (await page.request.get("/api/training/results")).json();
    expect(after.records.length).toBe(before + 1);
    expect(after.records.at(-1)).toMatchObject({ kind: "callouts", detail: { asked: 10 } });
    expect(after.achievements.map((a: { key: string }) => a.key)).toContain("first_session");
    await page.goto("/dashboard?tab=training");
    await expect(page.getByRole("heading", { name: "Training", exact: true })).toBeVisible();
    await expect(page.getByTestId("training-overview")).toBeVisible();
  });

  test("recoil trainer and lineup finder render with honest labelling", async ({ page }) => {
    await page.goto("/cs2-recoil-control-trainer");
    await expect(page.getByTestId("illustrative-warning")).toContainText("not the exact in-game spray");
    // Fire one full spray of the steady-climb pattern, pulling down while holding the button.
    await page.getByRole("button", { name: "Start drill" }).click();
    const box = (await page.locator("canvas").boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3);
    await page.mouse.down();
    for (let i = 0; i < 25; i++) { await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3 + i * 4); await page.waitForTimeout(110); }
    await page.mouse.up();
    await expect(page.getByTestId("spray-score")).toBeVisible();
    await expect(page.getByTestId("training-save-note")).toBeVisible();
    await page.screenshot({ path: "test-results/recoil-drill.png", fullPage: false });
    await page.goto("/cs2-grenade-lineup-finder");
    await page.locator("#lf-q").fill("window");
    await expect(page.getByTestId("lf-count")).toContainText(/\d+ lineups? found/);
    await expect(page.getByText("MIT licence").first()).toBeVisible();
  });
});
