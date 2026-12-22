import { newsImage, type Story } from "./news-media";

type Candidate = Pick<Story, "slug" | "category" | "publishedAt" | "createdAt">;
const stamp = (story: Candidate) => +(story.publishedAt ?? story.createdAt);

// Homepage highlights can wait for artwork. The archive and feeds publish immediately.
// Within a simultaneous edition prefer the first completed cover (normally the lead),
// then a mix of categories. Never promote three copies of the same fallback.
export function homeHighlights<T extends Candidate>(items: T[], covers: {slug: string; createdAt: Date}[]): T[] {
  const ready = new Map(covers.map(c => [c.slug, +c.createdAt]));
  const candidates = items.filter(item => ready.has(item.slug) || !newsImage(item.slug).startsWith("/news-art/"))
    .sort((a,b) => stamp(b) - stamp(a) || (ready.get(a.slug) ?? 0) - (ready.get(b.slug) ?? 0));
  const selected: T[] = [];
  while (candidates.length && selected.length < 3) {
    const next = candidates.findIndex(item => stamp(item) === stamp(candidates[0])
      && !selected.some(other => other.category === item.category));
    selected.push(...candidates.splice(Math.max(0, next), 1));
  }
  // Cold start with no prior editions. Match the three placeholder families in the art route.
  const placeholders = new Set<string>();
  for (const item of items) {
    if (selected.length === 3) break;
    if (selected.includes(item)) continue;
    const family = item.category === "tournament-news" || item.category === "patch-notes" ? item.category : "news";
    if (placeholders.has(family)) continue;
    placeholders.add(family);
    selected.push(item);
  }
  return selected;
}

export function sharedPublication(items: Candidate[]) {
  return items.length && items.every(item => stamp(item) === stamp(items[0])) ? new Date(stamp(items[0])) : null;
}
