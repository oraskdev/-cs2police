import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-premier-mode-and-cs-rating-explained",
  title: "CS2 Premier Mode and CS Rating Explained (Season Five)",
  description: "CS2 Premier mode and CS Rating explained: how you get a rating, the colour tiers, the new map pick system, seasons, medals and leaderboards.",
  category: "gameplay",
  summary: "Premier is CS2's main ranked mode. It requires Prime status, uses the Active Duty map pool, and gives you a single number called CS Rating once you have won ten matches. Since September 2026 the map is no longer chosen by bans: the two teams pick four maps between them and the game selects one at random. Valve has not published the rating formula, so any site that claims to calculate exact point gains is estimating.",
  body: `## What Premier is

CS2 has two ranked five-against-five modes. **Competitive** lets you queue for individual maps and gives you a separate [skill group](/guides/cs2-ranks-explained) on each. **Premier** is the mode Valve presents as the main competitive experience: one rating for everything, the same map pool as professional play, and a map selection phase before each match.

Requirements and format:

| Item | Detail |
|---|---|
| Access | Prime status. The game lists Premier among the features that require it |
| Rating | CS Rating, one number per player |
| Match length | 24 rounds in regulation, first to 13 |
| Overtime | Six rounds, with $10,000 start money |
| Map pool | Active Duty |

The Active Duty pool for Season Five is Ancient, Anubis, Cache, Dust II, Inferno, Mirage and Nuke. Cache replaced Overpass when the season began on 8 July 2026.

## Getting a CS Rating

Steam Support puts it simply: a CS Rating is assigned through Premier only. You do not start with one.

1. Queue for Premier, alone or in a party.
2. Win matches. Valve's season notes state that a rating is established by winning ten matches. Losses do not count towards the ten.
3. After the tenth win your rating appears and starts moving with each result.

A rating can also be hidden again. The game states that it expires after a period of inactivity, and that winning one match makes it visible again.

## What the number means

CS Rating is a single number that goes up when you win and down when you lose. The size of the change varies from match to match, and the game shows it to you.

Valve has not published how those amounts are calculated. It is reasonable to assume that the strength of the opposition matters, since that is how rating systems generally work, but we cannot verify the details and we will not present guesses as rules. In particular, there is no primary source for claims that individual statistics such as kills or damage change the points you receive.

### Colour tiers

The rating is displayed in a colour that changes every 5,000 points.

| CS Rating | Colour |
|---|---|
| 0 to 4,999 | Grey |
| 5,000 to 9,999 | Light blue |
| 10,000 to 14,999 | Blue |
| 15,000 to 19,999 | Purple |
| 20,000 to 24,999 | Pink |
| 25,000 to 29,999 | Red |
| 30,000 and above | Gold |

The boundaries are confirmed by Valve's release notes of 10 October 2023, which introduced promotion and relegation matches at every 5,000-point colour boundary: when you are about to cross one, the game marks the match as a promotion or relegation match. The colour names in the table are the ones the community uses.

## Map selection: picks, not bans

Until September 2026 the two teams took turns banning maps until one remained. Valve replaced that process on 22 September 2026. The current sequence, from the release notes:

1. Team 1 picks one map.
2. Team 2 picks two maps.
3. Team 1 picks a final map.
4. One of the four picked maps is selected at random, and the match begins.

Within each team the choice is made by vote. Valve's explanation was that players who invest time in developing strategies on a map should have a chance to benefit from it.

The practical consequence is that you can no longer rely on banning the maps you dislike. With seven maps in the pool and four picked each match, any map can come up, and a team that only knows two maps will regularly play on unfamiliar ground. It pays to have at least basic knowledge of every Active Duty map: the bomb sites, the main routes and the common names. Our [map callouts](/cs2-map-callouts) pages and the guide to [learning callouts](/guides/cs2-map-callouts-how-to-learn-them) are a starting point.

## Seasons and medals

Premier runs in seasons. Valve's posts give these start dates:

| Season | Began |
|---|---|
| One | 27 September 2023, with the release of CS2 |
| Two | 28 January 2025 |
| Three | 16 July 2025 |
| Four | 21 January 2026 |
| Five | 8 July 2026 |

At the start of Season Two, ratings were recalibrated based on the previous season's performance and every player had to win ten matches again to re-establish a rating. Season changes have also been when the map pool rotates.

Each season awards a medal to players who meet three conditions stated by Valve: an account in good standing, 25 Premier wins in the season, and an active CS Rating when the season ends. The medal's colour matches the highest rating you reached during the season, and it gains one bar for every 25 wins, up to five.

## Leaderboards

Steam Support describes the Premier leaderboards as follows:

- They show Prime players with a CS Rating, and the regional boards list the top 1,000 in each region.
- There are nine boards: Friends, World, Africa, Asia, Australia, China, Europe, North America and South America.
- Your region is determined by the servers you play on most.
- Your leaderboard name is locked for the season once set.

## Playing with friends

Parties are allowed, with limits. The launch notes state that players with a very high rating cannot party with unrated players, and in February 2025 Valve adjusted the logic that decides when two ratings are too far apart to queue together. Valve does not publish the exact thresholds; the game tells you when a party is not eligible.

The same launch notes introduced a penalty connected to cheating: when a party member is convicted of cheating and permanently banned, the players who queued with them are penalised with a loss of Profile Rank and CS Rating. Later notes also mention recovering points lost to a cheater. Queueing with strangers who offer to "boost" a rating is the quickest way to lose one.

## Improving your rating honestly

There is no trick in the system to exploit, and we would not publish one. What moves a rating over time is winning more rounds:

1. Learn the whole map pool well enough that no random selection is a disaster.
2. Review your losses. The [demo review guide](/guides/how-to-review-your-own-cs2-demos) describes a method that takes about twenty minutes per match.

For how Premier relates to Competitive skill groups and Wingman, see [CS2 ranks explained](/guides/cs2-ranks-explained).
`,
  faq: [
    { q: "How many wins do I need to get a CS Rating?", a: "Ten Premier wins. Valve's season notes state that at the start of a season players must establish, or re-establish, their CS Rating by winning 10 matches." },
    { q: "What are the CS Rating colours?", a: "The rating colour changes every 5,000 points: grey below 5,000, then light blue, blue, purple, pink, red, and gold from 30,000. Valve's notes confirm the 5,000-point colour boundaries; the colour names are the community's." },
    { q: "How are maps chosen in Premier now?", a: "Since 22 September 2026: Team 1 picks one map, Team 2 picks two, Team 1 picks a final map, and one of the four picked maps is selected at random. The older ban-down process was removed." },
    { q: "How is CS Rating calculated?", a: "Valve has not published the formula. The only authoritative numbers are the rating changes the game itself shows you for your own matches; third-party calculators are estimates." },
  ],
  sources: [
    { label: "Valve: Your Time is Now, 31 August 2023 (CS Rating, Premier, MR12)", url: "https://store.steampowered.com/news/app/730/view/3644028846252008595" },
    { label: "CS2 release notes, 22 September 2026: Premier map picks", url: "https://store.steampowered.com/news/app/730/view/674006995886407685" },
    { label: "Valve: Rush Hour, 22 September 2026 (why picks replaced bans)", url: "https://store.steampowered.com/news/app/730/view/711161056325533826" },
    { label: "CS2 release notes, 8 July 2026: Premier Season Five, Cache replaces Overpass", url: "https://store.steampowered.com/news/app/730/view/701021228894259245" },
    { label: "Valve: Seasons Change, 25 January 2025 (recalibration, 10 wins, medals)", url: "https://store.steampowered.com/news/app/730/view/520829437562848128" },
    { label: "CS2 release notes, 10 October 2023: promotion and relegation at 5,000-point boundaries", url: "https://store.steampowered.com/news/app/730/view/3773511773688537695" },
    { label: "Steam Support: Counter-Strike 2 Leaderboards", url: "https://help.steampowered.com/en/faqs/view/1BCF-10D0-1AF1-302C" },
    { label: "Steam Support: Competitive Skill Groups and Profile Rank", url: "https://help.steampowered.com/en/faqs/view/3204-9FB1-967F-1AC6" },
  ],
  relatedTools: ["cs2-economy-calculator", "cs2-map-callouts", "cs2-gameplay-review", "cs2-round-timers"],
  relatedGuides: ["cs2-ranks-explained", "cs2-economy-guide", "how-to-review-your-own-cs2-demos"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
