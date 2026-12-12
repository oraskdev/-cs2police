/** Server-only template fingerprints. Hash the public route and the React components it renders,
 * not timestamps, shared navigation, or the entire deployment. Data is tracked per URL separately. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

const routes: Record<string, string> = {};
function collect(file: string, files: Map<string,string>) {
  if (files.has(file)) return;
  const source = readFileSync(file, "utf8");
  files.set(file, source);
  for (const [, spec] of source.matchAll(/(?:from\s*|import\(\s*)["']((?:\.|@\/)[^"']+)["']/g)) {
    const base = spec.startsWith("@/") ? resolve("src", spec.slice(2)) : resolve(dirname(file), spec);
    const next = [base + ".tsx", join(base, "index.tsx")].find(existsSync);
    if (next) collect(next, files);
  }
}
for (const group of ["(site)", "intl"]) {
  const root = resolve("src/app", group);
  for (const name of readdirSync(root, { recursive: true, encoding: "utf8" }).sort()) {
    if (!/(^|[/\\])page\.tsx$/.test(name)) continue;
    const files = new Map<string,string>();
    collect(join(root, name), files);
    const hash = createHash("sha256");
    for (const [f, source] of [...files].sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)) {
      hash.update(relative(root, f).split(sep).join("/")).update("\0").update(source).update("\0");
    }
    routes["/" + name.split(sep).slice(0,-1).join("/")] = hash.digest("hex").slice(0,24);
  }
}
writeFileSync("src/generated/page-revisions.json", JSON.stringify(routes, null, 2) + "\n");
