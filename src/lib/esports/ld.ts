import { abs } from "../seo";
import type { MatchView } from "./data";

const STATUS: Record<string, string> = {
  canceled: "https://schema.org/EventCancelled",
  postponed: "https://schema.org/EventPostponed",
};

/**
 * SportsEvent for a match with a known start time and at least one known team. Only facts we store are used:
 * no venue is invented; an official broadcast (when PandaScore flags one) is the only location given.
 */
export function matchLd(m: MatchView, superEvent?: { name: string; path: string }) {
  if (!m.at || m.opponents.length === 0) return null;
  const main = m.streams.find((s) => s.main) ?? m.streams[0];
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: m.opponents.length === 2 ? `${m.opponents[0].name} vs ${m.opponents[1].name}` : m.name,
    sport: "Counter-Strike 2",
    startDate: m.at,
    ...(m.endAt ? { endDate: m.endAt } : {}),
    eventStatus: STATUS[m.status] ?? "https://schema.org/EventScheduled",
    competitor: m.opponents.map((o) => ({ "@type": "SportsTeam", name: o.name, ...(o.href ? { url: abs(o.href) } : {}) })),
    ...(main ? { eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode", location: { "@type": "VirtualLocation", url: main.url } } : {}),
    ...(superEvent ? { superEvent: { "@type": "SportsEvent", name: superEvent.name, url: abs(superEvent.path) } } : {}),
  };
}

export function tournamentLd(t: { name: string; path: string; beginAt: Date | null; endAt: Date | null; teams: { name: string; href: string | null }[] }) {
  if (!t.beginAt) return null;
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: t.name,
    url: abs(t.path),
    sport: "Counter-Strike 2",
    startDate: t.beginAt.toISOString(),
    ...(t.endAt ? { endDate: t.endAt.toISOString() } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    ...(t.teams.length ? { competitor: t.teams.slice(0, 32).map((x) => ({ "@type": "SportsTeam", name: x.name, ...(x.href ? { url: abs(x.href) } : {}) })) } : {}),
  };
}
