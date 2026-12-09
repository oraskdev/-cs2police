/**
 * CI gate for translations (spec section 30): every interface key in every locale, call sites in step with
 * en.json, translated pages complete. Exits 1 on any problem.
 *
 *   npx tsx scripts/i18n-check.ts            # check
 *   npx tsx scripts/i18n-check.ts --write-en # add/refresh static call-site keys in en.json, then check
 */
import fs from "node:fs";
import path from "node:path";
import { checkTranslations, coverageReport, readMessages, staticCalls } from "../src/i18n/check";
import { dynamicKeys } from "../src/i18n/dynamic-keys";

if (process.argv.includes("--write-en")) {
  const en = readMessages("en");
  for (const [key, uses] of staticCalls()) en[key] = uses[0].english;
  Object.assign(en, dynamicKeys());
  const sorted = Object.fromEntries(Object.entries(en).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(path.join(__dirname, "..", "src/i18n/messages/en.json"), JSON.stringify(sorted, null, 2) + "\n");
  console.log(`en.json: ${Object.keys(sorted).length} keys`);
}

const problems = checkTranslations();
const cov = coverageReport();
console.log("Page translations:", Object.entries(cov).map(([l, c]) => `${l} ${c.pages}/${c.total}`).join(", "));
if (problems.length) {
  console.error(`\n${problems.length} translation problem(s):`);
  for (const p of problems.slice(0, 200)) console.error(` - ${p}`);
  process.exit(1);
}
console.log("Translations complete.");
