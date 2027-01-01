import { describe, expect, it } from "vitest";
import { drawMonth, invitationKey, invitationTarget, JANUARY_FINAL, monthDraws, slotAt } from "@/lib/giveaway-calendar";

describe("UTC prize calendar", () => {
  it("has three unique rounds every month and no gaps at month or year boundaries", () => {
    const ids = new Set<string>();
    const start = new Date("2027-02-01T00:00:00Z");
    for (let m = 0; m < 48; m++) {
      const slots = monthDraws(start, m);
      expect(slots.map(s => s.startsAt.getUTCDate())).toEqual([1,11,21]);
      for (const [i, s] of slots.entries()) {
        expect(s.endsAt).toEqual((slots[i+1] ?? monthDraws(start, m+1)[0]).startsAt);
        expect(slotAt(s.startsAt)).toBe(i);
        expect(slotAt(new Date(+s.endsAt - 1))).toBe(i);
        expect(drawMonth(s.slug)).toEqual(slots[0].startsAt);
        expect(invitationTarget(invitationKey(s.slug)!)).toBe(s.slug);
        ids.add(s.id);
      }
    }
    expect(ids.size).toBe(144);
    expect(monthDraws(start,12)[2].endsAt.toISOString()).toBe("2028-03-01T00:00:00.000Z");
  });
  it("keeps the published January finale, including earlier email links", () => {
    const last = monthDraws(new Date("2027-01-10"))[2];
    expect(last.slug).toBe(JANUARY_FINAL);
    expect(last.endsAt.toISOString()).toBe("2027-01-31T23:59:00.000Z");
    expect(invitationTarget("january-invite-2027")).toBe(last.slug);
    expect(invitationTarget("invite-https://example.test")).toBeNull();
  });
});
