/** Calendar windows are UTC and half-open. February and 31-day months never drift. */
export const JANUARY_FINAL = "january-2027-knife-gloves";
export const SERIES_START = Date.UTC(2027, 0, 1);
export const SERIES_PRIZES = "Two winners. The first drawn receives one CS2 knife. The second receives one pair of CS2 gloves. CS2Police selects the exact items and contacts each winner privately.";

export function monthDraws(date: Date, offset = 0) {
  const month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1));
  const y = month.getUTCFullYear(), m = month.getUTCMonth();
  const key = month.toISOString().slice(0, 7);
  const name = month.toLocaleString("en", { month: "short", timeZone: "UTC" });
  return [1, 11, 21].map((start, i) => {
    const legacy = key === "2027-01" && i === 2;
    const startsAt = new Date(Date.UTC(y, m, start));
    const endsAt = new Date(i === 2 ? Date.UTC(y, m + 1, 1) : Date.UTC(y, m, start + 10));
    const id = key + "-" + (i + 1);
    return {
      id, slot: i + 1, slug: legacy ? JANUARY_FINAL : "knife-gloves-" + id,
      title: `${name} ${y} · Giveaway ${i + 1} of 3 · Knife and gloves`,
      startsAt: legacy ? new Date("2026-12-31T23:59:00Z") : startsAt,
      endsAt: legacy ? new Date("2027-01-31T23:59:00Z") : endsAt,
    };
  });
}

export function slotAt(date: Date) {
  return date.getUTCDate() <= 10 ? 0 : date.getUTCDate() <= 20 ? 1 : 2;
}

export function drawMonth(slug: string) {
  if (slug === JANUARY_FINAL) return new Date(SERIES_START);
  const match = /^knife-gloves-(\d{4}-(?:0[1-9]|1[0-2]))-[123]$/.exec(slug);
  return match ? new Date(match[1] + "-01T00:00:00Z") : null;
}

export function invitationKey(slug: string) {
  if (slug === JANUARY_FINAL) return "january-invite-2027";
  if (slug === "christmas-gloves") return "december-daily-2026";
  return drawMonth(slug) ? "invite-" + slug : null;
}

export function invitationTarget(campaign: string) {
  if (campaign === "january-invite-2027") return JANUARY_FINAL;
  if (campaign === "december-daily-2026") return "christmas-gloves";
  return campaign.startsWith("invite-") && drawMonth(campaign.slice(7)) ? campaign.slice(7) : null;
}

export function drawQuery(slug: string) {
  return "?draw=" + encodeURIComponent(slug);
}
