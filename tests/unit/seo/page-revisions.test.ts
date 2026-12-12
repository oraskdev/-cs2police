import { expect, it } from "vitest";
import { revise, templateFor } from "@/lib/page-revisions";

const origin = "https://cs2police.com";
const pages = [
  { loc: origin + "/guides/one", lastmod: "2026-12-05", revision: "first" },
  { loc: origin + "/guides/two", lastmod: "2026-12-08", revision: "second" },
];
it("tracks individual additions, edits and removals without changing unrelated dates", () => {
  const start = revise("guides", pages, origin, null, "2026-12-11");
  expect(start.changed).toEqual([]);
  const edited = [{ ...pages[0], revision: "revised" }, pages[1], { loc: origin + "/guides/three", revision: "new" }];
  const next = revise("guides", edited, origin, start.state, "2026-12-12");
  expect(next.changed).toEqual(["/guides/one","/guides/three"]);
  expect(next.urls.map((u) => u.lastmod)).toEqual(["2026-12-12","2026-12-08","2026-12-12"]);
  const after = revise("guides", edited.slice(0,2), origin, next.state, "2026-12-13");
  expect(after.changed).toEqual([]);
  expect(after.removed).toBe(1);
  expect(after.urls[0].lastmod).toBe("2026-12-12");
});
it("resolves distinct routes and rejects noncanonical links", () => {
  expect(templateFor("/de/guides/example", true)).toBeTruthy();
  expect(templateFor("/de/guides/example", true)).not.toEqual(templateFor("/guides/example", false));
  for (const loc of ["https://other.test/path",origin + "/a/../b", origin + "/about?token=test", origin + "//elsewhere"]) {
    expect(() => revise("pages", [{loc}], origin, null, "2026-12-12")).toThrow();
  }
});
