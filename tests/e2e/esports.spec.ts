import { expect, test, type Page } from "@playwright/test";
import { execSync } from "node:child_process";

// Local synthetic run only: seeds clearly synthetic rows (ids 9 900 000+) into the development database and removes
// them afterwards. No provider is called; the pages read only the database.
const DB = process.env.DATABASE_URL ?? "postgresql://cs2:cs2@localhost:5432/cs2police";
const sql = (q: string) => execSync(`psql "${DB}" -qAtc "${q.replace(/"/g, '\\"')}"`).toString().trim();
const RANGE = `"id" >= 9900000 AND "id" < 10000000`;
const cleanup = () => { for (const t of ["EsportsMatch", "EsportsTournament", "EsportsTeam"]) sql(`DELETE FROM "${t}" WHERE ${RANGE}`); };

const team = (id: number, name: string, slug: string) => ({ id, name, acronym: null, slug, imageUrl: null });
const WOLVES = team(9900001, "E2E Wolves", "e2e-wolves");
const RAVENS = team(9900002, "E2E Ravens", "e2e-ravens");
const TOUR_SLUG = "e2e-fixture-league-playoffs";
const THIN_SLUG = "e2e-fixture-cup-qualifier";

function seed() {
  const j = (v: unknown) => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  sql(`INSERT INTO "EsportsTeam" ("id","slug","name","players","fetchedAt","updatedAt") VALUES
    (${WOLVES.id}, '${WOLVES.slug}', '${WOLVES.name}', ${j([{ id: 9908001, name: "e2ealpha", firstName: "Fixture", lastName: "One", nationality: "DE", role: null }])}, now(), now()),
    (${RAVENS.id}, '${RAVENS.slug}', '${RAVENS.name}', '[]'::jsonb, now(), now())`);
  sql(`INSERT INTO "EsportsTournament" ("id","slug","name","leagueName","serieName","tier","prizepool","eventType","beginAt","endAt","teams","fetchedAt","updatedAt") VALUES
    (9906001, '${TOUR_SLUG}', 'Playoffs', 'E2E Fixture League', 'Season 1', 'a', '100000 United States Dollar', 'offline', now() - interval '2 days', now() + interval '5 days', ${j([WOLVES, RAVENS])}, now(), now()),
    (9906002, '${THIN_SLUG}', 'Qualifier', 'E2E Fixture Cup', NULL, NULL, NULL, 'online', now() + interval '40 days', now() + interval '42 days', '[]'::jsonb, now(), now())`);
  const m = (id: number, status: string, at: string, results: unknown[], extra = "") =>
    `(${id}, 'E2E match ${id}', '${status}', ${at}, ${status === "not_started" ? "NULL" : at}, 3, 'best_of', 9906001, '${TOUR_SLUG}', 'Playoffs', 'E2E Fixture League', 'Season 1', 'a', ${j([WOLVES, RAVENS])}, ${j(results)}, ${extra || "NULL"}, ${status === "not_started" ? j([{ url: "https://www.twitch.tv/e2e_official", language: "en", main: true }]) : "'[]'::jsonb"}, ARRAY[${WOLVES.id},${RAVENS.id}], now(), now())`;
  sql(`INSERT INTO "EsportsMatch" ("id","name","status","scheduledAt","beginAt","numberOfGames","matchType","tournamentId","tournamentSlug","tournamentName","leagueName","serieName","tier","opponents","results","winnerId","streams","teamIds","fetchedAt","updatedAt") VALUES
    ${m(9907001, "not_started", "now() + interval '1 day'", [])},
    ${m(9907002, "running", "now() - interval '1 hour'", [{ teamId: WOLVES.id, score: 1 }, { teamId: RAVENS.id, score: 0 }])},
    ${m(9907003, "finished", "now() - interval '1 day'", [{ teamId: WOLVES.id, score: 2 }, { teamId: RAVENS.id, score: 1 }], String(WOLVES.id))},
    ${/* Detail pages are indexed from six matches (tournament) and five (team): three more finished results. */ ""}
    ${m(9907004, "finished", "now() - interval '2 days'", [{ teamId: WOLVES.id, score: 2 }, { teamId: RAVENS.id, score: 0 }], String(WOLVES.id))},
    ${m(9907005, "finished", "now() - interval '3 days'", [{ teamId: WOLVES.id, score: 1 }, { teamId: RAVENS.id, score: 2 }], String(RAVENS.id))},
    ${m(9907006, "finished", "now() - interval '4 days'", [{ teamId: WOLVES.id, score: 2 }, { teamId: RAVENS.id, score: 1 }], String(WOLVES.id))}`);
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}
const robots = (page: Page) => page.locator('meta[name="robots"]').getAttribute("content");

test.describe.serial("esports center", () => {
  test.beforeAll(cleanup);
  test.afterAll(cleanup);

  test("renders an honest, noindexed empty state before the first data refresh", async ({ page }) => {
    test.skip(Number(sql(`SELECT count(*) FROM "EsportsMatch"`)) > 0, "development database already holds real esports data");
    const errors = watchErrors(page);
    await page.goto("/esports");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByTestId("esports-empty")).toContainText("Schedule loads after the first data refresh");
    expect(await robots(page)).toMatch(/noindex/);
    await expect(page.getByRole("link", { name: "PandaScore" })).toHaveAttribute("href", "https://pandascore.co/");
    await page.goto("/esports/tournaments");
    await expect(page.getByTestId("esports-empty")).toBeVisible();
    expect((await page.request.get("/esports/tournaments/does-not-exist")).status()).toBe(404);
    expect(errors, errors.join("\n")).toEqual([]);
  });

  test("renders live, upcoming and results from seeded rows, with detail pages and JSON-LD", async ({ page }) => {
    seed();
    const errors = watchErrors(page);
    await page.goto("/esports");
    await expect(page.getByTestId("esports-empty")).toHaveCount(0);
    expect(await robots(page)).not.toMatch(/noindex/);
    const main = page.locator("main");
    await expect(main.locator('[data-match-id="9907002"]')).toContainText("Live");
    await expect(main.locator('[data-match-id="9907003"]')).toContainText("2 : 1");
    await expect(main.locator('[data-match-id="9907001"]').getByRole("link", { name: /Official stream/ })).toHaveAttribute("href", "https://www.twitch.tv/e2e_official");
    // Times render in the viewer's zone after hydration; the UTC original stays available as the title.
    await expect(main.locator('[data-match-id="9907001"] time').first()).toHaveAttribute("title", /UTC$/);
    const ld = (await page.locator('script[type="application/ld+json"]').allTextContents()).map((s) => JSON.parse(s));
    expect(ld.some((x) => x["@type"] === "SportsEvent" && x.name === "E2E Wolves vs E2E Ravens")).toBe(true);

    await main.locator('[data-match-id="9907001"]').getByRole("link", { name: /E2E Fixture League/ }).click();
    await expect(page).toHaveURL(new RegExp(`/esports/tournaments/${TOUR_SLUG}$`));
    await expect(page.locator("h1")).toHaveText("E2E Fixture League · Season 1 · Playoffs");
    await expect(page.locator("main")).toContainText("100000 United States Dollar");
    expect(await robots(page)).not.toMatch(/noindex/);

    await page.goto(`/esports/teams/${WOLVES.slug}`);
    await expect(page.locator("h1")).toContainText("E2E Wolves");
    await expect(page.locator("main")).toContainText("e2ealpha");
    expect(await robots(page)).not.toMatch(/noindex/);

    await page.goto(`/esports/tournaments/${THIN_SLUG}`);
    await expect(page.locator("main")).toContainText("Limited data so far");
    expect(await robots(page)).toMatch(/noindex/);

    await page.goto("/cs2-tournament-calendar");
    await expect(page.locator("main").getByRole("link", { name: "E2E Fixture League · Season 1 · Playoffs", exact: true })).toBeVisible();
    expect(errors, errors.join("\n")).toEqual([]);
  });
});
