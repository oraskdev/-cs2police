import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { PREFIXED_LOCALES } from "@/i18n/config";

function duplicates(entries: [string, string][]) {
  const seen = new Map<string,string>();
  const problems: string[] = [];
  for (const [path, text] of entries) {
    if (!text) continue;
    const key = text.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]+/gu, "");
    if (seen.has(key)) problems.push(path + " duplicates " + seen.get(key));
    seen.set(key, path);
  }
  return problems;
}

it("checks for repeated stories across all editions, even under a new headline", () => {
  const stories = readdirSync("content/news").filter(f => /^\d{4}-.*\.json$/.test(f))
    .flatMap(file => JSON.parse(readFileSync("content/news/" + file, "utf8")) as {slug:string;body:string}[]);
  expect(stories.length).toBeGreaterThan(0);
  expect(duplicates(stories.map(s => [s.slug,s.body]))).toEqual([]);
});

it.each(PREFIXED_LOCALES)("checks %s for reused titles, snippets and full articles", (locale) => {
  const entries = Object.entries(JSON.parse(readFileSync("src/i18n/content/" + locale + ".json", "utf8")) as Record<string,Record<string,unknown>>);
  for (const key of ["title","description","body"]) {
    expect(duplicates(entries.map(([p,e]) => [p, typeof e[key] === "string" ? e[key] : ""]))).toEqual([]);
  }
});
