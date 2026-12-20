/** A missing file cannot be caught by validating the files on disk. Run before and after each scheduled edition. */
import { readFileSync, readdirSync } from "node:fs";
import { newsCalendarGaps } from "../src/lib/news-edition";

const through = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const editions = new Map<string, string[]>();
for (const file of readdirSync("content/news")) {
  if (!/^\d{4}-\d{2}-\d{2}(?:-supplement-[1-9]\d*)?\.json$/.test(file)) continue;
  const items: { slug: string }[] = JSON.parse(readFileSync("content/news/" + file, "utf8"));
  editions.set(file, items.map(item => item.slug));
}
const gaps = newsCalendarGaps(editions, through);
console.log(JSON.stringify({ through, gaps }));
if (gaps.length) process.exitCode = 1;
