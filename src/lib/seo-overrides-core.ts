import type { SeoOverride } from "@prisma/client";

/** Pure: the newest applied/live change per path, as the build consumes it. */
export function exportMap(rows: Pick<SeoOverride, "path" | "title" | "description" | "status" | "appliedAt">[]): Record<string, { title: string; description: string }> {
  const out: Record<string, { title: string; description: string; at: number }> = {};
  for (const r of rows) {
    if (r.status !== "APPLIED" && r.status !== "LIVE") continue;
    const at = r.appliedAt?.getTime() ?? 0;
    if (!out[r.path] || out[r.path].at < at) out[r.path] = { title: r.title, description: r.description, at };
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, { title: v.title, description: v.description }]));
}

