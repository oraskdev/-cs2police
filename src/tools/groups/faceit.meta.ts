import type { ToolMeta } from "../types";

/**
 * Optional FACEIT module. These tools are declared `unavailable` in the static registry and carry `module: "faceit"`:
 * they have no page, directory entry or sitemap URL until the owner supplies a FACEIT Data API key and switches the
 * module on in the admin panel (see src/lib/faceit.ts). Nothing here is ever rendered with placeholder data.
 */
const SOURCES = [
  { label: "FACEIT Data API documentation (docs.faceit.com)", url: "https://docs.faceit.com/docs/data-api/data" },
  { label: "Steam Web API — ISteamUser (used to resolve the Steam account first)", url: "https://partner.steamgames.com/doc/webapi/ISteamUser" },
];
const UPDATED = "2026-12-06";
const shared = {
  category: "steam" as const,
  department: "player-steam" as const,
  status: "unavailable" as const,
  module: "faceit" as const,
  unavailableReason: "The optional FACEIT module is switched off.",
  sources: SOURCES,
  dataDeps: ["FACEIT Data API v4 (players, player statistics)", "Steam Web API (to resolve the Steam account)"],
  updated: UPDATED,
  tests: ["tests/unit/core/faceit.test.ts"],
};

export const faceitTools: ToolMeta[] = [
  {
    ...shared,
    slug: "faceit-profile-finder",
    name: "FACEIT Profile Finder",
    title: "FACEIT Finder: Find a FACEIT Profile by Steam ID",
    description: "Find the FACEIT account linked to a Steam profile. Paste a Steam URL or SteamID64 to see the FACEIT nickname, CS2 level and Elo from FACEIT's official API.",
    h1: "FACEIT profile finder",
    blurb: "Find the FACEIT account linked to any Steam profile.",
    keywords: ["faceit finder", "faceit profile finder", "find faceit by steam id", "steam to faceit", "faceit checker"],
    summary: "Paste a Steam profile link, custom URL or SteamID64. We confirm the Steam account, then ask FACEIT's official Data API whether a CS2 profile is linked to it, and show the FACEIT nickname, skill level, Elo and region exactly as FACEIT reports them, with a link to the profile on FACEIT.",
    howTo: [
      "Copy the player's Steam profile link, or their SteamID64.",
      "Paste it into the box and press Find FACEIT profile.",
      "Read the FACEIT nickname, CS2 skill level, Elo and region, then open the profile on FACEIT for match history.",
    ],
    sections: [
      { heading: "How the lookup works", body: [
        "Every Steam account has a permanent 17-digit SteamID64. If you paste a custom URL, we first resolve it to that ID with the Steam Web API. We then send only that ID to FACEIT's Data API and ask for the player whose CS2 game profile carries it.",
        "FACEIT links a game account when the player connects Steam to their FACEIT account. If no link exists, FACEIT answers that no player was found, and that is what this page shows. It does not mean the player has never used FACEIT under another Steam account.",
      ] },
      { heading: "What the numbers mean", body: [
        "Skill level and Elo are FACEIT's own matchmaking values for CS2. They are shown as received, with the time of the request. If FACEIT omits a field, the page says “Not provided by FACEIT” instead of showing zero or an estimate.",
        "A level or an Elo figure describes results on FACEIT only. It is not a Premier rating, it says nothing reliable about a single match, and it is not evidence that someone cheats or plays fair.",
      ] },
      { heading: "Privacy and limits", body: [
        "Only public information that FACEIT's API returns for any caller is displayed. We do not store FACEIT lookups against your account, and lookups are rate-limited to prevent bulk harvesting of player data.",
      ] },
    ],
    faq: [
      { q: "Why does it say no FACEIT account is linked?", a: "FACEIT returned no CS2 player for that SteamID64. The player may not use FACEIT, or may use it with a different Steam account." },
      { q: "Can I search by FACEIT nickname instead?", a: "Not here. This tool goes from a Steam account to FACEIT. To look up a nickname, use FACEIT's own search." },
      { q: "Is this an official FACEIT tool?", a: "No. CS2Police is independent. The data comes from FACEIT's official Data API and is shown unchanged." },
      { q: "Does a high FACEIT level prove a player is legitimate?", a: "No. It is a matchmaking value, not a verdict about any player." },
    ],
    related: ["faceit-stats", "steam-profile-checker", "steamid-finder", "vac-ban-checker", "report-cs2-player"],
  },
  {
    ...shared,
    slug: "faceit-stats",
    name: "FACEIT Stats",
    title: "FACEIT Stats Checker for CS2: Elo, K/D, Win Rate",
    description: "Check a player's FACEIT CS2 stats from a Steam profile: level, Elo, matches, win rate, K/D and headshot percentage, shown exactly as FACEIT's API reports them.",
    h1: "FACEIT stats checker for CS2",
    blurb: "FACEIT level, Elo and lifetime CS2 stats for a Steam account.",
    keywords: ["faceit stats", "faceit stats checker", "faceit elo checker", "faceit level", "faceit kd", "cs2 faceit stats"],
    summary: "Paste a Steam profile link or SteamID64 to see the linked FACEIT account's CS2 skill level and Elo, plus the lifetime statistics FACEIT publishes for that player: matches, wins, win rate, average K/D, average headshot percentage and win streaks. Every value is FACEIT's own figure, shown with the time it was fetched.",
    howTo: [
      "Paste the player's Steam profile link or SteamID64.",
      "Press Show FACEIT stats.",
      "Read the level and Elo, then the lifetime table. Open the profile on FACEIT for per-match detail.",
    ],
    sections: [
      { heading: "Which statistics are shown", body: [
        "The table lists FACEIT's lifetime CS2 fields for the player, under FACEIT's own labels: Matches, Wins, Win Rate %, Average K/D Ratio, Average Headshots %, Longest Win Streak and Current Win Streak. A row appears only when FACEIT returns that field; nothing is calculated or filled in by us.",
        "Lifetime averages move slowly. They summarise every recorded CS2 match on that FACEIT account, so they describe a long history and not current form.",
      ] },
      { heading: "Reading the figures sensibly", body: [
        "Win rate and K/D depend on the level a player competes at, the roles they play and who they queue with. Two players with the same K/D at different Elo are not comparable, and a short account history makes every average noisy.",
        "None of these values can show that a player cheats. Unusual numbers have ordinary explanations, such as a new account owned by an experienced player. If you believe someone cheated in a FACEIT match, report it through FACEIT's own system, which has the match data.",
      ] },
      { heading: "Source and freshness", body: [
        "Data is requested live from FACEIT's Data API when you press the button and is not cached into a public page. If FACEIT is unreachable or refuses the request, the page says the data is unavailable.",
      ] },
    ],
    faq: [
      { q: "Why are some statistics missing?", a: "FACEIT did not return them for that player. We show only the fields FACEIT provides." },
      { q: "Are these CS2 or CS:GO numbers?", a: "The request asks FACEIT for the CS2 game profile and CS2 statistics only." },
      { q: "How do I report a cheater on FACEIT?", a: "Use the report option in the FACEIT match room. FACEIT handles its own platform; CS2Police cannot submit or influence those reports." },
      { q: "How often is the data updated?", a: "It is fetched from FACEIT each time you run a lookup, and the fetch time is shown under the result." },
    ],
    related: ["faceit-profile-finder", "steam-profile-checker", "vac-ban-checker", "cs2-ban-tracker", "report-cs2-player"],
  },
];
