/** The image budget covers only newly published, same-day UTC editions. */
export function dailyArtEligible(file: unknown, publishedAt: Date): boolean {
  const day = publishedAt.toISOString().slice(0, 10);
  return day >= "2026-12-12" && file === day + ".json";
}
