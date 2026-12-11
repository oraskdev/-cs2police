/** The Christmas campaign uses a conservative floor from the organizer's social tally.
 * Future giveaways start with their own on-site entries and inherit no social tally. */
export function giveawayMilestone(entries: number, startEntries: number | null, reportedSocial: number) {
  let participation = entries;
  if (startEntries !== null) {
    const openingFloor = Math.min(1200, startEntries + reportedSocial);
    participation = Math.min(entries + reportedSocial, openingFloor + Math.max(0, entries - startEntries));
  }
  return Math.floor(participation / 100) * 100;
}
