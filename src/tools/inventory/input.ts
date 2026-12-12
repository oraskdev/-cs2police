/** Strip only Steam's inventory suffix. The existing profile parser still validates the account. */
export function inventoryAccount(raw: string): string {
  const value = raw.trim();
  const profile =
    /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/(profiles|id)\/([^/?#\s]+)\/inventory\/?(?:[?#].*)?$/i.exec(
      value,
    );
  if (profile)
    return "https://steamcommunity.com/" + profile[1] + "/" + profile[2];
  const data =
    /^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\/inventory\/(\d{17})\/730\/2\/?(?:[?#].*)?$/i.exec(
      value,
    );
  return data?.[1] ?? value;
}

/** Only forward recognisable public inventory data. Never upload arbitrary clipboard contents. */
export function inventoryCopy(value: string): string | null {
  if (value.length > 12 * 1024 * 1024) return null;
  const raw = value.trim().replace(/^Pretty[- ]print\s*/i, "");
  if (!raw.startsWith("{") && !raw.startsWith("[")) return null;
  try {
    const body = JSON.parse(raw);
    const pages = Array.isArray(body) ? body : [body];
    if (!pages.length || pages.length > 5) return null;
    for (const page of pages) {
      const p = page?.response ?? page;
      if (
        !Array.isArray(p?.assets) ||
        !Array.isArray(p?.descriptions) ||
        !p.assets.length
      )
        return null;
      if (
        p.assets.some(
          (a: { appid?: unknown; classid?: unknown }) =>
            !a?.classid || (a.appid != null && String(a.appid) !== "730"),
        )
      )
        return null;
    }
    return raw;
  } catch {
    return null;
  }
}
