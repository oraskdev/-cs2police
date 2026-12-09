/** Pure display helpers shared by server pages and client components (no database or server imports). */

/** "ESL Pro League · Season 20 2024 · Playoffs", skipping parts that are missing or repeated. */
export function tournamentTitle(t: { leagueName: string | null; serieName: string | null; name: string }): string {
  const parts: string[] = [];
  for (const p of [t.leagueName, t.serieName, t.name]) {
    const v = p?.trim();
    if (v && !parts.some((x) => x.toLowerCase() === v.toLowerCase())) parts.push(v);
  }
  return parts.join(" · ") || t.name;
}
