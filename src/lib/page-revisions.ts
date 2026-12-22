import { fieldNotes } from "@/content/field-notes";
import { createHash } from "node:crypto";
import routes from "@/generated/page-revisions.json";
import overrides from "@/generated/seo-overrides.json";

const templates: Record<string, string> = routes;
const applied: Record<string, unknown> = overrides;
const dynamic = Object.keys(templates).filter((p) => p.includes("[")).sort((a, b) => b.length - a.length)
  .map((p) => [p, new RegExp("^" + p.replace(/\[[^\]]+\]/g, "[^/]+") + "$")] as const);

export function templateFor(path: string, localized: boolean) {
  if (templates[path]) return templates[path];
  return templates[dynamic.find(([pattern, re]) => pattern.startsWith("/[locale]") === localized && re.test(path))?.[0] ?? ""];
}

export const revisionKey = (name: string) => "seo.pages.v1." + name;
export const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 24);
export type Revisions = Record<string, string>;
export type SourceUrl = { loc: string; lastmod?: string; revision?: unknown };
/** Keep dates stable across unrelated deploys, including when the underlying source only has a review date.
 * Store no page text or user data. The last ten characters of each value hold the UTC modification date. */
export function revise<T extends SourceUrl>(name: string, rows: T[], origin: string, previous: Revisions | null, today: string) {
  const state: Revisions = {};
  const changed: string[] = [];
  const urls = rows.map((row): Omit<T, "revision" | "lastmod"> & { lastmod?: string } => {
    const path = row.loc.slice(origin.length);
    if (!path.startsWith("/") || path.startsWith("//") || new URL(row.loc).origin !== origin || new URL(row.loc).pathname !== path) {
      throw new Error("Invalid canonical sitemap URL in " + name);
    }
    const key = digest(path);
    const signature = digest([templateFor(path, name.startsWith("languages")), applied[path], row.lastmod, row.revision,
      ...(fieldNotes[path] ? [templates["#field-note"], fieldNotes[path]] : [])]);
    const last = previous?.[key];
    const same = last?.slice(0,24) === signature;
    if (previous && !same) changed.push(path);
    const lastmod = same ? last.slice(24) : previous ? today : (row.lastmod ?? "");
    state[key] = signature + lastmod;
    const url = { ...row, lastmod: lastmod || undefined };
    delete url.revision;
    return url;
  });
  const removed = previous ? Object.keys(previous).filter((key) => !state[key]).length : 0;
  return { urls, state, changed, removed };
}
