import type { Guide } from "./types";
import { GUIDES_A } from "./a";
import { GUIDES_B } from "./b";
import { GUIDES_C } from "./c";

import { guide as dpiGuide } from "./change-mouse-dpi-keep-cs2-sensitivity";
import { guide as profileLinkGuide } from "./steam-profile-url-vs-trade-link";

import { guide as inventoryGuide } from "./csgo-inventory-worth";

export const GUIDES: Guide[] = [...GUIDES_A, ...GUIDES_B, ...GUIDES_C, dpiGuide, profileLinkGuide, inventoryGuide];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
