/**
 * Server-side dictionaries. Import only from server components and route handlers: it bundles every locale.
 * Client components receive their locale's dictionary through <I18nProvider>.
 */
import en from "./messages/en.json";
import es from "./messages/es.json";
import pt from "./messages/pt.json";
import ru from "./messages/ru.json";
import de from "./messages/de.json";
import fr from "./messages/fr.json";
import tr from "./messages/tr.json";
import pl from "./messages/pl.json";
import uk from "./messages/uk.json";
import zh from "./messages/zh.json";
import he from "./messages/he.json";
import bg from "./messages/bg.json";
import fi from "./messages/fi.json";
import el from "./messages/el.json";
import sv from "./messages/sv.json";
import it from "./messages/it.json";
import nl from "./messages/nl.json";
import cs from "./messages/cs.json";
import da from "./messages/da.json";
import hu from "./messages/hu.json";
import ro from "./messages/ro.json";
import ar from "./messages/ar.json";
import { DEFAULT_LOCALE, type Locale } from "./config";
import { makeT, type Messages, type T } from "./t";

export const MESSAGES: Record<Locale, Messages> = { en, es, pt, ru, de, fr, tr, pl, uk, zh, he, ar, bg, fi, el, sv, it, nl, cs, ro, da, hu };

/** Dictionary for a locale; null for English (call sites carry the English text). */
export function messagesFor(locale: Locale): Messages | null {
  return locale === DEFAULT_LOCALE ? null : MESSAGES[locale];
}

export function getT(locale: Locale = DEFAULT_LOCALE): T {
  return makeT(messagesFor(locale));
}
