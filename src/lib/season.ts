/** Festive theme (snow and a Santa hat on the logo): December only, so it ends by itself at the end of the year (UTC). */
export function isFestive(now: Date = new Date()): boolean {
  return now.getUTCMonth() === 11;
}
