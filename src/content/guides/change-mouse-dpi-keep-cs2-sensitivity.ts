import type { Guide } from "./types";

export const guide: Guide = {
  "slug": "change-mouse-dpi-keep-cs2-sensitivity",
  "title": "Keep your CS2 sensitivity when changing mouse DPI",
  "description": "Calculate your new CS2 sensitivity when switching mouse DPI, check a worked example, and verify the same turning distance in a practice map.",
  "category": "settings",
  "summary": "Multiply your old mouse DPI by your old CS2 sensitivity, then divide by the new DPI. This keeps your unscoped turning distance consistent if the other input settings stay the same.",
  "body": "## Write down both settings before the switch\n\nRead the active DPI stage in your mouse software or on the mouse itself. A mouse advertised as supporting 26,000 DPI may be running at 800. Write down your current CS2 mouse sensitivity separately. You need the active values from the same setup. If your mouse switches profiles when CS2 launches, check the profile it uses in the game.\n\n## Calculate the replacement sensitivity\n\nAt 800 DPI and 1.2 sensitivity, the product is 960 eDPI. At 1600 DPI, divide 960 by 1600 to get 0.6. Going the other way, from 800 DPI to 400 DPI, gives 2.4. Enter the new value in CS2 and keep the zoom multiplier and horizontal rotation setting unchanged for this comparison. You can double-check the arithmetic with the [eDPI calculator](/edpi-calculator).\n\n## Verify the result on a practice map\n\nAim at a landmark without using a scope. Mark the starting position of your mouse on the pad and move it a measured distance horizontally. Repeat from the same landmark after the switch. If you end up facing a substantially different direction, check the active DPI stage, the decimal point and any automatic profile switch. Matching the angular distance does not reproduce the weight, feet or grip of a different mouse.",
  "sources": [
    {
      "label": "GameTracking-CS2 — mouse sensitivity and horizontal rotation settings",
      "url": "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/DumpSource2/convars.txt"
    }
  ],
  "relatedTools": [
    "edpi-calculator",
    "cs2-sensitivity-converter"
  ],
  "relatedGuides": [
    "how-to-choose-your-cs2-sensitivity",
    "fix-cs2-mouse-feels-wrong"
  ],
  "published": "2026-12-11",
  "updated": "2026-12-11"
};
