/** Build-time source signatures. Never use build time or checkout mtimes as page modification dates. */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EXPANSION } from "../src/tools/expansion/catalog";
import { formulas } from "../src/tools/workshop/formulas";
import { LIVE_TOOLS } from "../src/tools/registry";

const file = (path: string) => readFileSync(join("src/tools", path), "utf8");
const hash = (...parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 24);
const revisions: Record<string, string> = {};
const utility = hash(file("expansion/Utility.tsx"), file("expansion/calculations.ts"));
for (const spec of EXPANSION) revisions[spec.slug] = hash(utility, spec);
const widget = hash(file("workshop/Widget.tsx"), file("workshop/logic.ts"));
for (const [slug, formula] of Object.entries(formulas)) revisions[slug] = hash(widget, String(formula));

// The group registries map each slug to a lazy component. Shared components affect each of their pages.
for (const name of readdirSync("src/tools/groups").filter((f) => f.endsWith(".components.ts"))) {
  const groups = file("groups/" + name);
  for (const [, slug, path] of groups.matchAll(/["']?([a-z0-9-]+)["']?\s*:\s*dynamic\(\s*\(\)\s*=>\s*import\(["']([^"']+)["']\)/g)) {
    revisions[slug] = hash(file("groups/" + path + ".tsx"));
  }
}
revisions["cs2-skin-viewer"] = hash(revisions["cs2-skin-viewer"], file("viewer/model.ts"), file("viewer/viewer.module.css"), file("viewer/copy.ts"), readFileSync("src/tools/research/data/viewer.json.gz").toString("base64"));
revisions["report-cs2-player"] = hash(file("../app/(site)/report-now/page.tsx"));
for (const tool of LIVE_TOOLS) {
  if (!revisions[tool.slug]) console.warn("No component revision for", tool.slug, "using metadata and review date");
}
writeFileSync("src/generated/tool-revisions.json", JSON.stringify(revisions, null, 2) + "\n");
