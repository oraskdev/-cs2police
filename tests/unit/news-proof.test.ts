import { expect, it } from "vitest";
import { checkedCopy } from "@/lib/news-proof";
import { eligibleEdition } from "@/lib/jobs/news-review";

const source = { title: "On the final", description: "Inside the grand final", body: "## Maps\n\nFURIA won 2–1 at 18:30 UTC. [More](https://example.org)" };
const draft = { title: "La final", description: "Dentro de la gran final", body: "## Mapas\n\nFURIA perdió 2–1 a las 18:30 UTC. [Más](https://example.org)" };
const replacement = draft.body.split("\n\n")[1].replace("perdió", "ganó");
const validate = (text: string) => checkedCopy(source, draft, "es", { decision: "approve", changes: [{ unit: 3, replacement: text }] });
it("applies corrections without rewriting unaffected units or the draft", () => {
  expect(validate(replacement)).toEqual({ ...draft, body: "## Mapas\n\n" + replacement });
  expect(draft.body).toContain("perdió");
});
it("blocks an editorial hold, structural changes, foreign links and corrupted facts", () => {
  expect(() => checkedCopy(source, draft, "es", { decision: "hold", changes: [] })).toThrow("editor hold");
  for (const bad of ["2–1", "18:30", "UTC", "FURIA", "example.org"]) {
    expect(() => validate(replacement.replace(bad, "bad"))).toThrow();
  }
  expect(() => validate(replacement + "<img>")).toThrow();
  expect(() => validate(replacement + "\n\nExtra")).toThrow();
  expect(() => checkedCopy(source, source, "es", { decision: "approve", changes: [] })).toThrow("fallback");
});
it("limits automated reviews to the requested daily editions and supplements", () => {
  expect(eligibleEdition("2026-12-20.json")).toBe(false);
  expect(eligibleEdition("2026-12-21.json")).toBe(true);
  expect(eligibleEdition("2027-01-03-supplement-1.json")).toBe(true);
  expect(eligibleEdition("2027-01-03-extra.json")).toBe(false);
});

it("binds Chinese numeric dates to the specific English month and day while protecting game values", () => {
  const en = { ...source, body: "On May 18, Valve set the default to 2." };
  const verify = (body: string) => checkedCopy(en, { title: "叠人时的射击精度", description: "射击精度规则", body }, "zh", { decision: "approve", changes: [] });
  expect(verify("Valve 于 5 月 18 日将默认值设为 2。")).toBeTruthy();
  expect(() => verify("Valve 于 6 月 18 日将默认值设为 2。")).toThrow();
  expect(() => verify("Valve 于 5 月 2 日将默认值设为 18。")).toThrow();
  expect(() => verify("Valve 于 5 月 18 日将默认值设为 3。")).toThrow();
});
