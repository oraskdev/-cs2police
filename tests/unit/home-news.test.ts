import { expect, it } from "vitest";
import { homeHighlights, sharedPublication } from "@/lib/home-news";

const batch = ["analysis", "tournament-news", "tournament-news", "explainer"].map((category, i) => ({
  slug: "daily-" + i, category, publishedAt: new Date(100), createdAt: new Date(100 + i),
}));
const previous = { ...batch[0], slug: "yesterday", publishedAt: new Date(20) };
const cover = (index: number) => ({ slug: batch[index].slug, createdAt: new Date(100 + (index || 5)) });

it("uses finished covers and falls back to yesterday while the new batch renders", () => {
  const picked = homeHighlights([...batch, previous], [cover(1), cover(3), previous]);
  expect(picked).toEqual([batch[1], batch[3], previous]);
  expect(sharedPublication(picked)).toBeNull();
});

it("shows one genuine edition stamp and varies topics when timestamps tie", () => {
  const picked = homeHighlights(batch, [0,1,2,3].map(cover));
  expect(picked).toEqual([batch[1], batch[3], batch[0]]);
  expect(sharedPublication(picked)).toEqual(batch[0].publishedAt);
  expect(sharedPublication([])).toBeNull();
});

it("never repeats a placeholder family on a cold start", () => {
  expect(homeHighlights(batch, [])).toEqual([batch[0],batch[1]]);
});
