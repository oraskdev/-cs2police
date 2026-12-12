import { describe, expect, it } from "vitest";
import {
  allowedChange,
  matchesCategory,
  previousBetting,
  skinBetting,
  contact,
  identity,
  initial,
  lead,
  refreshDraft,
  audienceLine,
  templates,
  pitch,
  packages,
  placementOffers,
} from "@/lib/outreach/model";
import { eml, importRows } from "@/lib/outreach/files";
import { upgradeOriginal } from "@/lib/outreach/previous";
import directory from "@/lib/outreach/directory.json";
import { classifySaved } from "@/lib/outreach/catalogue";

const all = directory.map((d) => lead.parse(initial(contact.parse(d))));
describe("Partnership drafts", () => {
  it("starts with unique, price-free pitches and distinct role addresses", () => {
    expect(new Set(all.map(identity)).size).toBe(all.length);
    const emails = all.filter((l) => l.email).map((l) => l.email.toLowerCase());
    expect(new Set(emails).size).toBe(emails.length);
    for (const l of all) {
      expect(l.message).toContain(l.name);
      expect(allowedChange(l)).toBe("");
      for (const copy of Object.values(templates)) {
        const { subject, message } = pitch(l, l.placement, copy);
        expect(subject).toMatch(/first advertisers|founding advertising/i);
        expect(message).toMatch(/founding/i);
        expect(message).not.toMatch(
          /eligibil|verified|qualify|50,000|#1|\{[a-z]+\}/i,
        );
      }
    }
  });
  it("keeps CS skin betting separate from cases, trading and general betting", () => {
    const bets = all.filter((l) => matchesCategory(l, skinBetting));
    expect(bets.map(identity)).toEqual(
      expect.arrayContaining([
        "clash.gg",
        "csgoroll.com",
        "skinrave.gg",
        "csgofast.com",
        "csgopositive.com",
        "csgoempire.com",
        "500.casino",
      ]),
    );
    expect(all.some(previousBetting)).toBe(false);
    expect(all.some((l) => l.category === "Case opening")).toBe(true);
    for (const l of bets) {
      expect(l.category).toBe(skinBetting);
      expect(l.placement).toBe("Inventory bundle");
      expect(l.message).toMatch(/adults in permitted markets/);
    }
    for (const category of ["Gambling", "Betting tech"] as const) {
      const saved = { ...all[0], category, source: "https://book.example" };
      expect(matchesCategory(saved, "")).toBe(false);
      expect(matchesCategory(saved, skinBetting)).toBe(false);
      expect(matchesCategory(saved, "Previous")).toBe(true);
      expect(() =>
        importRows(
          "website,category\nexample.org," + category,
          skinBetting,
          all,
        ),
      ).toThrow();
    }
    expect(importRows("a.example", skinBetting, all).rows[0].category).toBe(
      skinBetting,
    );
  });
  it("reclassifies saved skin sites without changing drafts, opt-outs or revisions", () => {
    const original = all.find((l) => identity(l) === "clash.gg")!;
    const saved = {
      ...original,
      category: "Case opening" as const,
      stage: "Do not contact" as const,
      message: "An existing custom draft",
      revision: 7,
    };
    expect(classifySaved(saved)).toEqual({ ...saved, category: skinBetting });
    expect(
      classifySaved({ ...saved, source: "https://skin.club" }).category,
    ).toBe("Case opening");
  });
  it("updates only unedited, unsent templates for reclassified skin sites", () => {
    const c = contact.parse({
      ...all.find((l) => identity(l) === "clash.gg"),
      category: "Case opening",
    });
    const prior = initial(c);
    const next = classifySaved(prior);
    expect(next.message).toContain("adults in permitted markets");
    expect(next.placement).toBe(prior.placement);
    expect(classifySaved({ ...prior, message: "Custom pitch" }).message).toBe(
      "Custom pitch",
    );
    expect(classifySaved({ ...prior, stage: "Contacted" }).message).toBe(
      prior.message,
    );
    expect(importRows("csgoempire.com", skinBetting, all).skipped).toBe(1);
  });
  it("supports every placement in the price-free partner guide", () => {
    expect(packages).toEqual(
      expect.arrayContaining([
        "Sitewide exposure",
        "Sticky header",
        "Pop-up banner",
        "VAC Ban Checker",
        "CS2 Inventory Lookup",
        "CS2 Inventory Value Checker",
      ]),
    );
    for (const placement of packages) {
      for (const category of ["Trading", skinBetting, "Gambling"] as const) {
        const l = { ...all[0], category, placement };
        const draft = lead.parse({ ...l, ...pitch(l, placement) });
        expect(draft.message).toContain(placementOffers[placement]);
        expect(allowedChange(draft)).toBe("");
        expect(upgradeOriginal(draft, false)).toEqual(draft);
        expect(pitch(l, placement, "{package} / {idea}").message).toContain(
          placement + " / ",
        );
      }
    }
  });
  it("suggests the inventory and setup packages for relevant new prospects", () => {
    expect(initial({ ...all[0], category: "Skins" }).placement).toBe(
      "Inventory bundle",
    );
    expect(initial({ ...all[0], category: "Hardware" }).placement).toBe(
      "Setup tools",
    );
  });
  it("uses the member claim only with supporting data and protects edited pitches", () => {
    const sample = all[0];
    expect(refreshDraft(sample, true).message).toContain(audienceLine);
    expect(refreshDraft(refreshDraft(sample, true), false).message).toBe(
      sample.message,
    );
    const edited = {
      ...sample,
      subject: "Custom",
      message: "Manually drafted message",
    };
    expect(upgradeOriginal(edited, true)).toEqual(edited);
    expect(refreshDraft(edited, true)).toEqual(edited);
  });
  it("handles CSV, categories, bare domains, website and mailbox duplicates", () => {
    const data =
      'name,website,email,category\n"QA, Site",test.example,office@test.example,Skins\nQA,www.test.example,,\nB,second.example,OFFICE@test.example,\nC,' +
      all[0].source +
      ",,";
    const { rows, skipped } = importRows(data, "Other", all);
    expect(skipped).toBe(3);
    expect(rows[0]).toMatchObject({ category: "Skins", name: "QA, Site" });
    expect(
      importRows("a.example\nb.example", "Trading", all).rows,
    ).toHaveLength(2);
    expect(() =>
      importRows("https://admin@example.com", "Other", []),
    ).toThrow();
    expect(() => importRows("javascript:alert(1)", "Other", [])).toThrow();
  });
  it("requires a saved reply to quote and preserves opt-outs", () => {
    const l = all[0];
    const reply = { ...l, stage: "Replied" as const };
    expect(allowedChange({ ...reply, quote: "25" }, l)).toMatch(/reply/);
    expect(allowedChange({ ...reply, message: "USD 25" }, l)).toMatch(/reply/);
    expect(
      allowedChange({ ...reply, message: "USD 25", quote: "25" }, reply),
    ).toBe("");
    expect(allowedChange(l, { ...l, stage: "Do not contact" })).toMatch(
      /opted out/,
    );
    expect(
      lead.safeParse({ ...l, email: "x@y.com\r\nBcc: foo@bar.com" }).success,
    ).toBe(false);
    expect(
      lead.safeParse({ ...l, subject: "test\nCc: foo@bar.com" }).success,
    ).toBe(false);
  });
  it("exports single unsent drafts without internal notes", () => {
    const l = { ...all[0], notes: "private note", quote: "999.00" };
    const mime = eml(l, [
      {
        filename: "deck.pdf",
        mime: "application/pdf",
        data: new Uint8Array([1, 2, 3]),
      },
    ]);
    expect(mime).toContain("X-Unsent: 1\r\nTo: " + l.email + "\r\n");
    expect(mime).toContain("AQID");
    expect(mime).not.toMatch(/private note|999\.00|\r\nB?Cc:/i);
    expect(mime).toContain(
      Buffer.from(l.message.replace(/\n/g, "\r\n"))
        .toString("base64")
        .slice(0, 60),
    );
  });
});
