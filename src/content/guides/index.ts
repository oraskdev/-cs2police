import type { Guide } from "./types";
import { GUIDES_A } from "./a";
import { GUIDES_B } from "./b";

export const GUIDES: Guide[] = [...GUIDES_A, ...GUIDES_B];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
