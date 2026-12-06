import type { Guide } from "../types";

export const guide: Guide = {
  slug: "cs2-ranks-explained",
  title: "CS2 Ranks Explained: Skill Groups, CS Rating, Profile Rank",
  description: "CS2 ranks explained: the 18 Competitive skill groups from Silver I to Global Elite, per-map ranking, Wingman, CS Rating and what Profile Rank means.",
  category: "gameplay",
  summary: "CS2 has three separate things that players call a rank. Competitive and Wingman use the 18 classic skill groups, from Silver I to The Global Elite, and in Competitive you hold a separate one for every map. Premier uses a numeric CS Rating instead. Profile Rank, the number from 1 to 40, only measures experience points and says nothing about skill.",
  body: `## Three systems, three meanings

When someone asks "what rank are you?" in CS2, the honest answer is "in which mode?".

| System | Where it applies | What it looks like | What it measures |
|---|---|---|---|
| Skill group | Competitive (per map) and Wingman | A badge, Silver I to The Global Elite | Match results in that mode |
| CS Rating | Premier | A number with a colour | Match results in Premier |
| Profile Rank | Your whole account | A number from 1 to 40 | Experience points from playing |

Steam Support is explicit that these are calibrated separately: the skill group through competitive matchmaking only, the CS Rating through Premier only.

## The 18 skill groups

The names, in order from lowest to highest, as they appear in the game files:

| Tier | Skill groups |
|---|---|
| Silver | Silver I, Silver II, Silver III, Silver IV, Silver Elite, Silver Elite Master |
| Gold Nova | Gold Nova I, Gold Nova II, Gold Nova III, Gold Nova Master |
| Master Guardian | Master Guardian I, Master Guardian II, Master Guardian Elite, Distinguished Master Guardian |
| Eagle and above | Legendary Eagle, Legendary Eagle Master, Supreme Master First Class, The Global Elite |

Steam Support compares skill groups to an Elo rating in chess: they predict how well players will perform against each other, so that two evenly matched teams win about half of their games each. Valve does not publish the calculation or how players are distributed across the groups. Charts that show a percentage of players per rank come from third-party sites that sample their own users, so read them as rough indications.

## Competitive: one skill group per map

In Competitive you choose which maps to queue for, and your skill group is tracked separately on each one. A player can be Master Guardian on a map they play every day and unranked on one they never touch.

How it works, according to Steam Support and the release notes:

1. **Earning a skill group.** You need to win the number of matches shown on the map. Since 25 June 2024 per-map skill groups are revealed after two wins on that map.
2. **Where it is shown.** In the main menu, in party lobbies and on the scoreboard next to your name.
3. **Inactivity.** After an extended break the skill group is hidden, because the system is less confident about where you fit. Winning one match on that map brings it back.
4. **Resets.** On 21 January 2026 Valve adjusted the underlying rank values and expired all existing per-map skill groups, to be shown again once the required wins were earned. Larger adjustments like this can happen again.

The benefit of the per-map system is that you can learn a new map without it dragging down a rank you have earned elsewhere, and without being matched as if you already knew it.

### Playing with lower-ranked friends

Steam Support answers this directly: you do not need to avoid it. Matchmaking takes a lower-skilled friend into account when finding a match, and the system predicts how each team member will perform, so a loss with a lower-skilled teammate is unlikely to affect your skill group significantly.

## Wingman

Wingman is the two-against-two mode on smaller map layouts. It uses the same 18 names, but it is a separate skill group: the game labels it a Wingman Skill Group and tracks it independently of Competitive. As in Competitive, the game tells you how many wins you still need to establish it.

## Premier: CS Rating

Premier replaces the badges with a number. You establish it by winning ten Premier matches, it moves up and down with each result, and its colour changes every 5,000 points. Premier also uses the Active Duty map pool and a map pick phase instead of letting you choose maps.

There is no official conversion between CS Rating and skill groups. Tables that equate, say, a certain rating with Gold Nova are estimates made by players. The full detail is in [Premier mode and CS Rating explained](/guides/cs2-premier-mode-and-cs-rating-explained).

## Profile Rank

Profile Rank is the number shown on your profile, above the skill group. Steam Support describes it as follows:

- It increases through match XP, which is earned in both casual and competitive matchmaking and awarded when a match concludes.
- The maximum is 40.
- At the maximum you can choose to receive a Service Medal, which resets your Profile Rank to 1. Doing so does not affect your skill group or your Prime eligibility.

It is a measure of time played. A rank 40 player and a rank 5 player can have the same skill.

## Why a rank can drop or vanish

| What you see | Likely reason |
|---|---|
| No skill group on a map | You have not won the required number of matches there yet |
| "Expired" or a hidden badge | Inactivity. Win one match |
| Skill group lower after a break | The system reassesses you when you return |
| Sudden loss of wins or rank | Steam Support: if a member of your recent parties was permanently banned for cheating, your wins and skill group may be adjusted |
| CS Rating hidden | Expired through inactivity; win one Premier match |

The cheating-related adjustment is worth taking seriously. The launch notes for CS2 state that when a party member is convicted of cheating and permanently banned, their associates are penalised with a loss of Profile Rank and CS Rating. Play with people you trust.

## What actually raises a rank

Steam Support's advice is short: skill groups are calculated automatically and cannot be modified, and if you always play your best your skill group will give you well-matched teammates and opponents. In other words, a rank follows your results; it cannot be pushed directly. We do not cover boosting, smurfing or other ways around the system, which make matches worse for everyone and can cost you the account's standing.

The things that reliably help:

1. **Play fewer maps better.** In Competitive, pick two or three maps and learn their [callouts](/guides/cs2-map-callouts-how-to-learn-them) and common grenades.
2. **Practise with a purpose.** Fifteen focused minutes before queueing beats an hour of aimless deathmatch. See [how to practice in CS2](/guides/how-to-practice-in-cs2).
3. **Review losses.** One reviewed demo teaches more than five more matches played the same way. See [how to review your own demos](/guides/how-to-review-your-own-cs2-demos).
`,
  faq: [
    { q: "How many ranks are there in CS2?", a: "Competitive and Wingman use 18 skill groups, from Silver I to The Global Elite. Premier does not use them; it shows a numeric CS Rating with a colour that changes every 5,000 points." },
    { q: "Why do I have a different rank on every map?", a: "Since CS2 launched, Competitive skill groups are assigned per map. Steam Support says you need to win the number of matches shown on a map to earn a skill group there; since June 2024 that number is two." },
    { q: "Why did my CS2 rank disappear?", a: "Steam Support gives two reasons: inactivity, in which case winning one match shows it again, or an adjustment because someone you queued with was permanently banned for cheating. Valve also expired all per-map skill groups in January 2026 when it adjusted the underlying values." },
    { q: "Does Profile Rank affect matchmaking?", a: "Profile Rank is earned through match XP and reflects playtime, not skill. Steam Support describes it separately from skill groups and CS Rating. The maximum is 40, after which you can claim a Service Medal and start again from rank 1." },
  ],
  sources: [
    { label: "Steam Support: CS2 Competitive Skill Groups and Profile Rank", url: "https://help.steampowered.com/en/faqs/view/3204-9FB1-967F-1AC6" },
    { label: "CS2 release notes, 25 June 2024: per-map skill groups revealed after two wins", url: "https://store.steampowered.com/news/app/730/view/4257672198473442891" },
    { label: "CS2 release notes, 21 January 2026: per-map skill groups expired and recalculated", url: "https://store.steampowered.com/news/app/730/view/511855214544814590" },
    { label: "CS2 release notes, 27 September 2023: launch, party penalties", url: "https://store.steampowered.com/news/app/730/view/3747614808335403091" },
    { label: "CS2 English strings: skill group names and tooltips (SteamDatabase GameTracking-CS2)", url: "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/resource/csgo_english.txt" },
    { label: "Valve: Your Time is Now, 31 August 2023 (CS Rating and Premier)", url: "https://store.steampowered.com/news/app/730/view/3644028846252008595" },
  ],
  relatedTools: ["cs2-gameplay-review", "cs2-aim-trainer", "cs2-map-callouts", "cs2-economy-calculator"],
  relatedGuides: ["cs2-premier-mode-and-cs-rating-explained", "how-to-practice-in-cs2", "how-to-review-your-own-cs2-demos"],
  published: "2026-12-06",
  updated: "2026-12-06",
};
