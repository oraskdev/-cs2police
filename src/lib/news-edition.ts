/** The image budget covers only newly published, same-day UTC editions. */
export function dailyArtEligible(file: unknown, publishedAt: Date): boolean {
  const day = publishedAt.toISOString().slice(0, 10);
  return day >= "2026-12-12" && file === day + ".json";
}

/** Side features do not satisfy the daily commission. Count each slug only once. */
export function newsCalendarGaps(editions: Map<string, string[]>, through: string) {
  const end = new Date(through + "T00:00:00Z");
  if (!Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== through) {
    throw new Error("Expected a valid UTC date (YYYY-MM-DD)");
  }
  const gaps: { day: string; count: number; needed: number; missingFile: boolean }[] = [];
  const seen = new Set<string>();
  for (let t = Date.UTC(2026, 11, 12); t <= end.getTime(); t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const before = seen.size;
    for (const [file, slugs] of editions) {
      if (file.slice(0, 10) !== day || !/^(?:-supplement-[1-9]\d*)?\.json$/.test(file.slice(10))) continue;
      for (const slug of slugs) if (slug) seen.add(slug);
    }
    const count = seen.size - before;
    const missingFile = !editions.has(day + ".json");
    if (missingFile || count < 15) gaps.push({ day, count, needed: Math.max(0, 15 - count), missingFile });
  }
  return gaps;
}
