// A fresh checkout always contains the corrected version. Revert only this reporting change,
// without checking out an old deployment, dropping columns or overwriting new editions.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { reportingKey } from "../src/lib/reporting-build";

function revert() {
  const bundle = JSON.parse(readFileSync("scripts/reporting-reverse.json", "utf8")) as {
    patch: string[];
    changes: Record<string, [string[], unknown, unknown][]>;
  };
  const writes = new Map<string,string>();
  for (const [file, changes] of Object.entries(bundle.changes)) {
    const data = JSON.parse(readFileSync(file, "utf8"));
    for (const [keys, current, previous] of changes) {
      const object = keys.slice(0, -1).reduce((root, key) => root[key], data);
      const key = keys[keys.length - 1];
      if (JSON.stringify(object[key] ?? null) !== JSON.stringify(current)) throw Error("Reporting rollback conflict in " + file);
      if (previous == null) delete object[key];
      else object[key] = previous;
    }
    writes.set(file, JSON.stringify(data, null, 2) + "\n");
  }
  for (const flags of [["--check"], []]) {
    execFileSync("git", ["apply", "--whitespace=nowarn", ...flags, "-"], { input: bundle.patch.join("") });
  }
  for (const [file, text] of writes) writeFileSync(file, text);
  const marker = "src/lib/reporting-build.ts";
  writeFileSync(marker, readFileSync(marker, "utf8").replace('"corrected"', '"previous"'));
}

async function main() {
  if (process.env.RENDER !== "true") return;
  const db = new PrismaClient();
  try {
    const setting = await db.setting.findUnique({ where: { key: reportingKey } });
    if (setting?.value === "previous") revert();
    console.log("[reporting] selected", setting?.value === "previous" ? "previous" : "corrected");
  } finally { await db.$disconnect(); }
}

main().catch(() => { console.error("Cannot safely build the selected reporting release. Check database connectivity or patch conflicts."); process.exitCode = 1; });
