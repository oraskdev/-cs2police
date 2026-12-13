import type { ToolMeta } from "../types";
import { BYMYKEL, SRC } from "../research/versions";

export const viewer: ToolMeta = {
  slug: "cs2-skin-viewer", name: "CS2 Skin Viewer", category: "economy", department: "skin-intelligence",
  title: "Free CS2 Skin Viewer – Compare Wear, Stickers & Phases",
  h1: "CS2 skin viewer and sticker preview",
  description: "Preview CS2 skins, compare wear grades side by side, try sticker combinations and open an inspect link in CS2 with your chosen float and pattern seed.",
  blurb: "Compare finishes, preview a sticker craft and inspect your chosen float and seed in CS2.",
  keywords: ["CS2 skin viewer","CS2 sticker simulator","CS2 skin inspect link generator","CS2 wear comparison","CS2 pattern seed preview","Doppler phase comparison","CSGO skin tester"],
  summary: "Search for a finish, move the float slider or try a sticker combination. Compare two looks in your browser, then inspect your chosen pattern in CS2. No sign-in required.",
  howTo: [
    "Pick a skin or search by name. Choose a wear grade or a Doppler phase where available.",
    "Select Compare to keep the first look on the left. Change the finish or wear on the right and drag the divider.",
    "Close comparison to add stickers. Drag them on the image, then use Inspect in CS2 for the game preview with default sticker slots."
  ],
  sections: [
    { heading: "How the wear preview works", body: [
      "Each finish has a permitted float interval. The viewer limits the slider to that interval and looks up the Steam catalog image for the selected wear grade. On a finish with the full range, the boundaries are 0.07 for Minimal Wear, 0.15 for Field-Tested, 0.38 for Well-Worn and 0.45 for Battle-Scarred.",
      "Steam sometimes supplies the same artwork for two adjacent grades. Try comparing the lowest and highest available grades first. If you want to judge a small change within a grade, use the in-game preview. A catalog thumbnail cannot tell you where an individual scratch will appear."
    ] },
    { heading: "Comparing patterns and phases", body: [
      "The paint index identifies the finish. Some market listings group several paint indices under a single name. Pick a Doppler phase to see its own reference image and send its paint index to CS2. Keep the wear setting fixed while comparing phases to make the colour differences easier to see.",
      "A pattern seed sets the placement of a pattern on applicable finishes. Enter a number from 0 to 1000 and open the inspect link to see the result in the game. The browser image stays the same when only the seed changes. Two different seeds can look very similar on some finishes."
    ] },
    { heading: "Planning a sticker craft before buying", body: [
      "Try a single sticker first. Drag it onto a clear area of the picture or focus it with the keyboard and use the arrow keys. You can place another copy of the same design to compare repeated artwork with a mix of designs. The flat layout is a visual sketch. Game links use the chosen sticker IDs in slot order and leave exact placement to CS2.",
      "Steam Market opens the listing for the selected finish and condition. The price of a particular craft depends on the actual item. Check its own inspect link before buying, especially when the stickers, pattern or phase are important to you."
    ] }
  ],
  examples: [
    { title: "AK-47 Redline wear", body: "Select Minimal Wear, pin the image with Compare and switch to Battle-Scarred. Move the divider across the red lines to compare the two catalog images." },
    { title: "Karambit Doppler", body: "Pin Ruby and select Sapphire. Both phases use the same Steam Market name, but the inspect links use different paint indices." }
  ],
  faq: [
    {q:"Is this CS2 skin viewer free?",a:"Yes. The viewer runs in your browser without a Steam login. Opening an in-game preview requires Steam and CS2."},
    {q:"Can I rotate the skin in 3D?",a:"Select Inspect in CS2 to rotate the item in the game. The web preview uses flat catalog images."},
    {q:"Why do some skins have fewer wear grades?",a:"Their float limits exclude some conditions. A finish starting at 0.10 cannot be Factory New."},
    {q:"Does previewing a sticker use an inventory item?",a:"No. Preview links describe a hypothetical item. They do not modify your inventory or apply any stickers."},
    {q:"Can I see my own skin?",a:"Use the inventory checker and select the exact copy to see its available details. This tool creates a new preview from your choices."}
  ],
  sources: [
    {label:"ByMykel/CSGO-API · finish and wear images",url:`https://github.com/ByMykel/CSGO-API/blob/${BYMYKEL.commit}/public/api/en/skins_not_grouped.json`},
    {label:"ByMykel/CSGO-API · sticker definitions",url:SRC.bymykelStickers},
    {label:"CS2 Inspect Library · preview format",url:"https://github.com/sak0a/cs2-inspect-lib"}
  ],
  dataDeps:["ByMykel catalog "+BYMYKEL.commit.slice(0,7),"Valve Steam CDN"],
  updated:"2026-12-13", related:["cs2-sticker-catalog","cs2-doppler-phase-checker","cs2-float-calculator","cs2-inventory-value"],
  status:"live", tests:["tests/unit/skin-viewer.test.ts"]
};
