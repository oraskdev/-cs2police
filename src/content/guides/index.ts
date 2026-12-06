import type { Guide } from "./types";

export const GUIDES: Guide[] = [];

export function getGuide(slug: string): Guide | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
