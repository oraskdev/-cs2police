/**
 * Message keys built at runtime (t(`nav:${href}`, label) and similar): key → English text, derived from the same
 * source data the components use. scripts/i18n-check.ts and the unit tests keep en.json in step with this.
 */
import { NAV } from "@/components/Header";
import { COLS } from "@/components/Footer";
import { COPY } from "@/tools/steam/SteamLookup";
import { BAND_TEXT } from "@/tools/sens/sens.logic";
import { COLOUR_PRESETS, OUTLINE_NAMES } from "@/tools/config/crosshair.logic";
import { COMMAND_INDEX_CATEGORIES } from "@/tools/data/command-index.generated";

export function dynamicKeys(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const n of NAV) out[`nav:${n.href}`] = n.label;
  for (const c of COLS) {
    out[`footer.col:${c.title}`] = c.title;
    for (const [href, label] of c.links) out[`footer:${href}`] = label;
  }
  for (const [mode, c] of Object.entries(COPY)) {
    out[`lookup.${mode}.label`] = c.label;
    out[`lookup.${mode}.placeholder`] = c.placeholder;
    out[`lookup.${mode}.cta`] = c.cta;
  }
  for (const [band, b] of Object.entries(BAND_TEXT)) {
    out[`band.${band}.label`] = b.label;
    out[`band.${band}.note`] = b.note;
  }
  OUTLINE_NAMES.forEach((n, i) => { out[`xh.outline.${i}`] = n; });
  for (const p of COLOUR_PRESETS) out[`xh.colour.${p.name}`] = p.name;
  for (const c of COMMAND_INDEX_CATEGORIES) out[`cmd.cat.${c.id}`] = c.label;
  return out;
}
