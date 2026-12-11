import { expect, it } from "vitest";
import { giveawayMilestone } from "@/lib/giveaway-milestone";

it("advances the Christmas display only after each full hundred additional entries", () => {
  for (const [entries, milestone] of [[12,1200],[13,1200],[111,1200],[112,1300],[211,1300],[212,1400]]) {
    expect(giveawayMilestone(entries, 12, 9000)).toBe(milestone);
  }
});
it("bounds the display by reported participation and isolates subsequent giveaways", () => {
  expect(giveawayMilestone(12,12,0)).toBe(0);
  expect(giveawayMilestone(12,12,500)).toBe(500);
  expect(giveawayMilestone(12,null,9000)).toBe(0);
  expect(giveawayMilestone(199,null,9000)).toBe(100);
});
