import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NoteText, blocks } from "@/components/community/NoteText";
import { cleanText, zonedToUtc } from "@/lib/community/text";
import { skillLabel } from "@/lib/community/finder";
import { teamStats } from "@/lib/community/teams";

describe("team notes rendering", () => {
  it("never interprets HTML in a note", () => {
    const html = renderToStaticMarkup(createElement(NoteText, { text: "# Plan <img src=x onerror=alert(1)>\n- <script>alert(1)</script>\n**bold** and `cl_hud 1`" }));
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("<strong");
    expect(html).toContain("<code");
  });
  it("parses headings, bullets, numbered steps and paragraphs", () => {
    expect(blocks("# A\n- one\n- two\n1. first\ntext\nmore\n\n## B").map((b) => b.kind)).toEqual(["h1", "ul", "ol", "p", "h2"]);
  });
  it("strips control and bidi characters", () => {
    expect(cleanText("a\u0000b‮c\r\nd", 100)).toBe("abc\nd");
  });
});

describe("time zones", () => {
  it("converts wall-clock times in a zone to UTC on both sides of DST", () => {
    expect(zonedToUtc("2027-01-10", "19:30", "Europe/Berlin")!.toISOString()).toBe("2027-01-10T18:30:00.000Z");
    expect(zonedToUtc("2027-07-10", "19:30", "Europe/Berlin")!.toISOString()).toBe("2027-07-10T17:30:00.000Z");
    expect(zonedToUtc("2027-07-10", "19:30", "America/New_York")!.toISOString()).toBe("2027-07-10T23:30:00.000Z");
    expect(zonedToUtc("2027-07-10", "19:30", "Not/AZone")).toBeNull();
  });
});

describe("labels and stats", () => {
  it("labels every skill value as self-declared", () => {
    for (const k of ["premier", "faceit", "self"]) expect(skillLabel(k, "x")).toMatch(/self-declared/);
  });
  it("computes team W/L/D by map", () => {
    const s = teamStats([{ map: "mirage", won: 13, lost: 7 }, { map: "mirage", won: 12, lost: 12 }, { map: "nuke", won: 5, lost: 13 }]);
    expect(s).toMatchObject({ played: 3, wins: 1, draws: 1, losses: 1, winRate: 33, roundDiff: -2 });
    expect(s.perMap[0]).toEqual({ map: "mirage", played: 2, wins: 1, losses: 0, draws: 1 });
  });
});
