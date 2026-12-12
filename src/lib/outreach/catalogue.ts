import directory from "./directory.json";
import {
  contact,
  identity,
  skinBetting,
  fresh,
  pitch,
  templates,
  type Lead,
} from "./model";

export const catalogue = directory.map((c) => contact.parse(c));
const skinSites = new Set(
  catalogue.filter((c) => c.category === skinBetting).map(identity),
);

// Use the same classification for saved records on the page and in revision checks.
// Leave custom drafts, opt-outs and contact details untouched.
export function classifySaved(l: Lead): Lead {
  if (
    skinSites.has(identity(l)) &&
    ["Gambling", "Case opening", "Betting tech"].includes(l.category)
  ) {
    const updated: Lead = { ...l, category: skinBetting };
    // Only revise wording when the entire unsent draft still matches a generated template.
    if (fresh(l)) {
      for (const template of Object.values(templates)) {
        for (const verified of [false, true]) {
          const old = pitch(l, l.placement, template, undefined, verified);
          if (old.subject === l.subject && old.message === l.message)
            return {
              ...updated,
              ...pitch(updated, l.placement, template, undefined, verified),
            };
        }
      }
    }
    return updated;
  }
  return l;
}
