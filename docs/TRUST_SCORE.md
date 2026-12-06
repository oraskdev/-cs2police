# CS2Police Trust Score — methodology

The CS2Police Trust Score is our own 0–100 estimate built from public account data. It is **not** Valve's
Trust Factor (which nobody outside Valve can read) and it is neither proof of cheating nor proof of fair play.

- Code: `src/lib/trust-score.ts` (pure function `computeTrustScore`), inputs mapped in `src/lib/steam/insights.ts` (`trustInput`).
- The point tables in that file (`AGE_STEPS`, `BAN_TIERS`, …) are the single source of truth. The same tables are
  rendered on every result under "How this score is calculated" (`TRUST_METHOD`), so the page can never drift from the code.
- Tests: `tests/unit/core/trust-score.test.ts`.

## Formula

Start at 50, add or remove points per signal, clamp to 0–100 (or to the ban cap).

| Signal | Points |
|---|---|
| No VAC/game bans on record | +10 |
| VAC ban, most recent ban <1y / 1–3y / 3–7y / >7y | −40 / −30 / −20 / −12, score capped at 30 / 45 / 60 / 70 |
| Game ban, same recency tiers | −35 / −25 / −15 / −10, same caps |
| More than one VAC ban, or more than one game ban | further −5 each |
| Community ban / economy "banned" / economy "probation" | −15 / −15 / −8 |
| Account age <30d / <6m / <1y / 1–3y / 3–5y / 5–10y / 10y+ | −15 / −8 / −3 / +4 / +8 / +12 / +15 |
| Steam level 0 / 1–4 / 5–9 / 10–19 / 20–49 / 50+ | −5 / 0 / +2 / +4 / +6 / +8 |
| CS2 hours <10 / 10–49 / 50–199 / 200–499 / 500–1,499 / 1,500+ | −8 / −4 / 0 / +4 / +7 / +10 |
| Games owned 0–1 / 2–4 / 5–19 / 20–99 / 100+ | −3 / 0 / +2 / +4 / +5 |
| Friends 0 / 1–9 / 10–49 / 50+ | −2 / 0 / +2 / +3 |
| Community profile set up / not set up | +1 / −4 |
| Public profile / private or limited | +2 / 0 |
| Leetify matches analysed <50 / 50–199 / 200+ | 0 / +2 / +4 |
| Each platform ban listed by Leetify (max 3) | −15 |

Bands: Established 75–100 · Typical 55–74 · Mixed or limited signals 35–54 · High risk signals 0–34.

## Rules that must not change without a product/legal review

1. Performance numbers (K/D, headshot %, accuracy, time to damage, ratings, ranks, win rate) are never inputs.
   `TrustInput` has no field for them.
2. Privacy is not penalised. A hidden signal adds nothing and removes nothing; it lowers `confidence`
   (4+ history signals = high, 2–3 = medium, 1 = low) and is listed in `missing`.
3. No ban record, or no history signal at all → no number, only "Not enough public data for a score".
4. Bans keep Steam's meaning: account-wide, game not identified. Wording stays neutral ("risk signals").
5. Lookup results stay `noindex` and out of sitemaps.

## Data sources

Steam Web API: GetPlayerSummaries, GetPlayerBans, GetSteamLevel, GetOwnedGames, GetFriendList (count only),
GetBadges, GetUserStatsForGame (display only). Optional: Leetify public API (`src/lib/leetify.ts`, kill switch
`flag.leetify`) — attribution and no-storage rules from Leetify's developer guidelines apply; responses are
cached in memory only (15 minutes) and never written to the database.
