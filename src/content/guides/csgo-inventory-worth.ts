import type { Guide } from "./types";

export const guide: Guide = {
  slug: "csgo-inventory-worth",
  title: "How much is my old CS:GO inventory worth?",
  description: "Find your old CS:GO items in CS2, check their estimated value by Steam profile, and see how missing prices and duplicate skins affect the total.",
  category: "account",
  summary: "Your CS:GO items carried over to CS2 on the same Steam account. Use that profile in the inventory value checker to get a USD estimate, or open your CS2Police dashboard to check your connected account automatically.",
  body: `## Find the right inventory

On Steam, open your profile, choose Inventory and select Counter-Strike 2. Copy your profile link into the inventory checker. If you have played on several accounts, check each profile separately. Steam shares the items that are visible under that account’s inventory privacy settings.

## Read the estimate

The checker multiplies each matched Skinport price by the number of copies. Three cases priced at $2 each contribute $6. Compare the number of priced items with the number read. Storage unit contents are outside the visible inventory, and rare patterns or applied stickers can change what a buyer would pay. Use the item list to see which stacks account for most of the estimate.`,
  sources: [
    { label: "Counter-Strike 2 and the transition from CS:GO", url: "https://www.counter-strike.net/cs2" },
    { label: "Skinport item prices", url: "https://docs.skinport.com/" },
  ],
  relatedTools: ["cs2-inventory-value", "cs2-inventory-lookup"],
  relatedGuides: ["steam-profile-url-vs-trade-link"],
  published: "2026-12-11",
  updated: "2026-12-11",
};
