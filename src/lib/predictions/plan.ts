export const PASS = "guessfc_month";
export const PRICE_CENTS = 2999;
export const FREE = 1;
export const PREMIUM = 20;
export const HUB = "/cs2-predictions";

export function utcStart(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

// Preserve paid time on early renewal. Clamp a 29th–31st to the last available day.
export function passPeriod(now: Date, currentEnd?: Date | null) {
  const startsAt = currentEnd && currentEnd > now ? currentEnd : now;
  const expiresAt = new Date(startsAt);
  expiresAt.setUTCMonth(startsAt.getUTCMonth() + 1, 1);
  const last = new Date(Date.UTC(expiresAt.getUTCFullYear(), expiresAt.getUTCMonth() + 1, 0));
  expiresAt.setUTCDate(Math.min(startsAt.getUTCDate(), last.getUTCDate()));
  return { startsAt, expiresAt };
}

export const ULTIMATE = "guessfc_ultimate_month";
export const passes = { premium: PASS, ultimate: ULTIMATE } as const;
export type Pass = (typeof passes)[keyof typeof passes];
export function isPass(product: string): product is Pass {
  return product === PASS || product === ULTIMATE;
}
export function passPrice(product: Pass) {
  return product === ULTIMATE ? 4999 : PRICE_CENTS;
}
export const grantDays = [1, 7, 30, 365] as const;
