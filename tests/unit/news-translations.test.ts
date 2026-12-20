import { expect, it, vi } from "vitest";
import { directTranslation, anchoredTranslation, prepareTranslation } from "@/lib/jobs/news-translate";
import { dictionaryStory, queueDailyTranslations, storyHash } from "@/lib/news-translations";
import { PREFIXED_LOCALES } from "@/i18n/config";
import edition from "../../content/news/2026-12-16.json";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), createMany: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: { contentItem: { findMany: mocks.findMany }, newsTranslation: { createMany: mocks.createMany } } }));

it("queues the whole edition except existing translations, including on a repeated import", async () => {
  mocks.findMany.mockResolvedValue(edition);
  mocks.createMany.mockResolvedValue({ count: 0 });
  for (let n = 0; n < 2; n++) await queueDailyTranslations("2026-12-16.json", edition);
  const [first, second] = mocks.createMany.mock.calls;
  expect(first).toEqual(second);
  expect(first[0].skipDuplicates).toBe(true);
  let fromDictionary = 0;
  for (const item of edition) for (const locale of PREFIXED_LOCALES) {
    if (dictionaryStory(item, locale)) { fromDictionary++; continue; }
    expect(first[0].data).toContainEqual({ slug: item.slug, locale, sourceHash: storyHash(item) });
  }
  expect(fromDictionary).toBeGreaterThanOrEqual(36);
  expect(first[0].data).toHaveLength(315 - fromDictionary);
});

it("automatically includes future lead and non-lead stories, skips edits and non-daily files", async () => {
  const stories = edition.map(a => ({ ...a, slug: "future-" + a.slug }));
  mocks.findMany.mockResolvedValue(stories);
  mocks.createMany.mockClear();
  await queueDailyTranslations("2026-12-15.json", stories);
  await queueDailyTranslations("2026-12-17-extra.json", stories);
  expect(mocks.createMany).not.toHaveBeenCalled();
  await queueDailyTranslations("2026-12-17.json", stories);
  expect(mocks.createMany.mock.calls[0][0].data).toHaveLength(315);
  await queueDailyTranslations("2026-12-17.json", [{ ...stories[0], title: "Edit" }]);
  expect(mocks.createMany.mock.calls[1][0].data).toHaveLength(0);
});

it("round trips all paragraphs, headings, numbers, names and links, rejecting incomplete responses", () => {
  for (const item of edition) {
    const { input, restore } = prepareTranslation(item, "es");
    const { units } = JSON.parse(input);
    const changed = Object.fromEntries(Object.entries(units).map(([k, v]) => [k, "Texto " + v]));
    const result = restore(changed);
    expect(result.body.replaceAll("Texto ", "")).toBe(item.body);
    expect(() => restore({ ...changed, s2: "" })).toThrow();
    expect(() => restore({ ...changed, s2: changed.s2 + " 100" })).toThrow();
    expect(() => restore({ ...changed, s2: changed.s2 + "@P33@" })).toThrow();
    expect(() => restore(units)).toThrow();
  }
});

it("uses contextual retries without losing or changing repeated values", () => {
  for (const item of edition) {
    const { input, restore } = prepareTranslation(item, "es", true);
    const { units } = JSON.parse(input);
    const changed = Object.fromEntries(Object.entries(units).map(([k, v]) => [k, "Texto " + v]));
    expect(restore(changed).body.replaceAll("Texto ", "")).toBe(item.body);
    expect(() => restore({ ...changed, s2: changed.s2 + "{{Valve}}" })).toThrow();
    expect(() => restore({ ...changed, s2: changed.s2 + "{{999}}" })).toThrow();
  }
});

it("reassembles protected values locally even on the last fallback", () => {
  for (const item of edition) {
    const { input, restore, format } = anchoredTranslation(item, "es");
    const answer: Record<string, string> = {};
    for (const line of JSON.parse(input)) {
      for (const [, id, value] of line.matchAll(/<(t\d+)>(.*?)<\/\1>/gs)) answer[id] = "Texto " + value;
    }
    expect(Object.keys(answer)).toEqual(format.schema.required);
    expect(restore(answer).body.replaceAll("Texto ", "")).toBe(item.body);
    expect(() => restore({ ...answer, t0: "invalid 123" })).toThrow();
  }
});

it("checks uninterrupted translations for numeric, entity and source drift", () => {
  for (const item of edition) {
    const { input, restore } = directTranslation(item, "es");
    const { units } = JSON.parse(input);
    const changed = Object.fromEntries(Object.entries(units).map(([k, v]) => [k, "Texto " + v]));
    expect(restore(changed).body.replaceAll("Texto ", "")).toBe(item.body);
    expect(() => restore({ ...changed, s2: changed.s2 + " 100" })).toThrow();
    expect(() => restore({ ...changed, s2: changed.s2 + " [link](https://example.org)" })).toThrow();
  }
});

it("keeps mixed-case player and fantasy handles intact in news translations", () => {
  const story = { title: "Fantasy rankings", description: "Final results", body: "ZywOo and marcelolsm2" };
  const { restore } = directTranslation(story, "es");
  const result = { s0: "Clasificación de fantasía", s1: "Resultados finales", s2: "ZywOo y marcelolsm2" };
  expect(restore(result).body).toBe(result.s2);
  expect(() => restore({ ...result, s2: "Zywoo y marcelolsm2" })).toThrow();
  expect(() => restore({ ...result, s2: "ZywOo y otro2" })).toThrow();
});
