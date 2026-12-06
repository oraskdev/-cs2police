# CS2Police.com — content backlog toward 1,000 pages

Written 2026-12-06 against the code and data in this repository.

**Read this first.** This file has two parts that must not be mixed up:

- **Part 1, "Live today"**, lists pages that exist, are indexable and are in the sitemap. The counts were confirmed by a script that imported the live registries.
- **Part 2, "Backlog"**, lists pages that **do not exist yet**. None of them is built, none is in the sitemap, and none is counted as delivered. Every example title in Part 2 is a proposal, not a published page.

1,000 is a planning target. It is not a promise and it is not a reason to publish a weak page. A family that cannot meet its quality gate ships fewer pages or none, and the shortfall is not filled with filler.

No traffic, search-volume or ranking figures appear here. Priorities are editorial judgement and must be re-ranked with Search Console and keyword-tool data once the site has some.

---

## Part 1 — Live today

| Section | URL pattern | Live, indexable pages | Source of the count |
|---|---|---:|---|
| Tools | `/<slug>` | 51 | `LIVE_TOOLS` in `src/tools/registry.ts` (57 defined: 4 unavailable, 2 in the optional FACEIT module) |
| Guides | `/guides/<slug>` | 36 | `GUIDES` in `src/content/guides` (18 in `a/`, 18 in `b/`) |
| Console commands | `/commands/<slug>` | 150 | `COMMANDS` in `src/content/commands` (150 unique slugs) |
| Maps | `/maps/<slug>` | 10 | `MAPS` in `src/content/maps` (7 Active Duty, 3 reserve; 342 callouts) |
| Static and hub pages | fixed paths | 19 | `STATIC_PAGES` in `src/lib/sitemap.ts` |
| **Total** | | **266** | Matches `sitemapUrls: 266` in `docs/seo-crawl-report.json` |
| News | `/news/<slug>` | not counted | Stored in the database. 0 in the local crawl report; the production number cannot be read from code. |

The 19 static pages: `/`, `/tools`, `/cs2-report-bot`, `/guides`, `/news`, `/maps`, `/commands`, `/research`, `/about`, `/contact`, `/report-abuse`, `/privacy`, `/terms`, `/acceptable-use`, `/disclaimer`, `/refund-policy`, `/security`, `/media-kit`, `/embed`.

**Exists but deliberately not counted and not indexed:**

- Two optional-module tools (`faceit-profile-finder`, `faceit-stats`): 404 until the FACEIT module is enabled in the admin panel, then indexable.
- Four unavailable tools (`cs2-inventory-lookup`, `cs2-inventory-value`, `cs2-skin-price-comparison`, `cs2-tournament-calendar`): noindex, out of the sitemap.
- `/pro-settings`: noindex, 0 verified entries.
- `/embed/<slug>` (7 embeddable calculators): noindex by design.
- Sitemap sections `lineups`, `settings` and `languages`: valid and empty.

---

## Part 2 — Backlog (not built, not counted as delivered)

### Arithmetic

| | Pages |
|---|---:|
| Live today (Part 1) | 266 |
| Backlog families A–M (below) | 734 |
| **Planning total** | **1,000** |

| # | Family | Priority | Planned pages | Running backlog total |
|---|---|---|---:|---:|
| A | More console commands | P1 | 200 | 200 |
| B | Removed and renamed CS:GO commands | P1 | 20 | 220 |
| C | Error-message pages | P1 | 63 | 283 |
| D | More how-to and troubleshooting guides | P1 | 45 | 328 |
| E | Comparison ("X vs Y") guides | P2 | 25 | 353 |
| F | Individual settings pages | P2 | 30 | 383 |
| G | More sensitivity converter pairs | P2 | 15 | 398 |
| H | Weapon and grenade pages | P2 | 41 | 439 |
| I | Glossary terms | P2 | 30 | 469 |
| J | News and patch notes | P2 | 30 | 499 |
| K | Grenade lineups | P3 | 105 | 604 |
| L | Pro settings | P3 | 30 | 634 |
| M | Localisation | P3 | 100 | 734 |

Check: 200 + 20 + 63 + 45 + 25 + 30 + 15 + 41 + 30 + 30 + 105 + 30 + 100 = 734. 266 + 734 = 1,000.

By priority: P1 = 328, P2 = 171, P3 = 235.

### Gates that apply to every family

These come from the existing release crawl (`scripts/seo-crawl.ts`) and the site's content rules. A page that fails any of them is not published.

1. At least 250 words of server-rendered original text.
2. Unique title, meta description and single H1.
3. Self-referencing canonical, valid JSON-LD, breadcrumb.
4. Listed on its hub and linked from at least two related pages; no orphans.
5. Every factual claim has a source and a "last reviewed" or "verified on" date.
6. No overlap with an existing page's primary keyword. If a proposed page duplicates a live one, improve the live page instead and drop the proposal.
7. No promises about bans, report outcomes or other players' guilt.
8. Added to the sitemap only when the above pass. Empty sections stay empty.

---

### A. More console commands — P1 — 200 pages

- **URL pattern:** `/commands/<slug>` (existing pattern; grows the reference from 150 to 350).
- **Data source required:** the convar and command dumps of the live build already used by the dataset (SteamDatabase GameTracking-CS2, `DumpSource2/convars.txt` and `commands.txt`), Valve's default key bindings file and the official release notes.
- **Quality gate:** the name must be present in the dump for the build being verified; default, range and cheat flag come from the dump, never from CS:GO memory; 2–4 original paragraphs and at least one worked example; the existing dataset unit tests must pass. Commands that players cannot usefully change (developer-only or hidden) are left out.
- **Status:** not built. The names below are **candidates to check**. Any that are absent from the current dump move to family B or are dropped.

Example titles (candidates):

1. `mp_limitteams`: CS2 Server Setting Explained
2. `mp_maxmoney`: CS2 Server Setting Explained
3. `mp_round_restart_delay`: CS2 Server Setting Explained
4. `mp_halftime`: CS2 Server Setting Explained
5. `mp_overtime_enable`: CS2 Server Setting Explained
6. `mp_overtime_maxrounds`: CS2 Server Setting Explained
7. `mp_warmuptime`: CS2 Practice Setting Explained
8. `mp_warmup_start`: CS2 Practice Command Explained
9. `mp_swapteams`: CS2 Server Command Explained
10. `mp_scrambleteams`: CS2 Server Command Explained
11. `mp_unpause_match`: CS2 Server Command Explained
12. `mp_death_drop_gun`: CS2 Server Setting Explained
13. `mp_solid_teammates`: CS2 Server Setting Explained
14. `mp_drop_knife_enable`: CS2 Server Setting Explained
15. `bot_place`: CS2 Bot Command Explained
16. `bot_knives_only`: CS2 Bot Command Explained
17. `bot_pistols_only`: CS2 Bot Command Explained
18. `bot_kill`: CS2 Bot Command Explained
19. `sv_gravity`: CS2 Server Setting Explained
20. `sv_airaccelerate`: CS2 Server Setting Explained
21. `sv_showimpacts_time`: CS2 Practice Setting Explained
22. `give`: CS2 Practice Command Explained
23. `kill`: CS2 Console Command Explained
24. `status`: CS2 Console Command Explained
25. `clear`: CS2 Console Command Explained
26. `callvote`: CS2 Console Command Explained
27. `+attack`: CS2 Bind Command Explained
28. `+reload`: CS2 Bind Command Explained
29. `+showscores`: CS2 Bind Command Explained
30. `snd_headphone_eq`: CS2 Audio Setting Explained

### B. Removed and renamed CS:GO commands — P1 — 20 pages

These are the dataset's deliberate exclusions. The live dataset contains only commands that exist in the verified build, and a unit test (`tests/unit/commands/dataset.test.ts`) asserts that nine removed names are absent. People still search for them, and the honest answer ("removed; here is what replaced it") is a page worth having.

- **URL pattern (proposed):** `/commands/removed/<slug>`. These must stay **out of** the `COMMANDS` dataset so the existing test keeps passing; they need their own small content type.
- **Data source required:** absence from the live build dump, plus the official release note that removed or replaced the command where one exists.
- **Quality gate:** the page states plainly that the command does not work in CS2, cites the evidence, and links to the live replacement command or tool. No page without a confirmed replacement or a confirmed "there is none".
- **Status:** not built. Items 1–9 are the names in the test; 10–15 are candidates to confirm against the dump.

Example titles:

1. `net_graph` in CS2: removed, and what shows the same data now
2. `cl_righthand` in CS2: removed, and how to switch hands instead
3. `cl_updaterate` in CS2: why it no longer exists
4. `cl_cmdrate` in CS2: why it no longer exists
5. `cq_netgraph` in CS2: removed, and what replaced it
6. `cl_crosshairgap` in CS2: renamed in the rebuilt crosshair system
7. `cl_crosshair_outlinethickness` in CS2: what changed
8. `r_drawothermodels` in CS2: not available
9. `bindtoggle` in CS2: removed, and what to use instead
10. `cl_interp_ratio` in CS2: does it still do anything? (candidate)
11. `cl_crosshairsize` in CS2: the current equivalent (candidate)
12. `cl_crosshairthickness` in CS2: the current equivalent (candidate)
13. `cl_bob_lower_amt` in CS2: is it still there? (candidate)
14. `cl_viewmodel_shift_left_amt` in CS2: is it still there? (candidate)
15. `mat_queue_mode` in CS2: is it still there? (candidate)

### C. Error-message pages — P1 — 63 pages (ceiling)

- **URL pattern (proposed):** `/errors/<slug>`.
- **Data source required:** already in the repository. `src/tools/gameplay/errors.data.ts` holds 63 entries in 8 categories behind the CS2 Error Finder tool, each with the exact message, meaning, causes, fixes and an official source, with a recorded verification date.
- **Quality gate:** exact message text as the H1; causes and fixes in safe order; a source per entry; each page must clear 250 words. Entries that duplicate each other (for example the two "VAC was unable to verify" variants) or that are already covered by a live guide (`fix-vac-was-unable-to-verify-your-game-session`, `fix-cs2-failed-to-reach-any-official-servers`, `cs2-secure-mode-and-trusted-launch-errors`, `cs2-cooldowns-and-competitive-bans`) are merged into the existing page instead of published separately. **63 is therefore a ceiling**; the final number is set at the merge step and will be lower.
- **Status:** not built as pages. The data exists only inside the tool.

Example titles (messages taken verbatim from the dataset):

1. "Connection to server denied by VAC": meaning and safe fixes
2. "You have been kicked because the game server only allows Trusted accounts"
3. "VAC Live has detected a cheater and ended the match": what it means for you
4. "Unable to fetch network configuration by HTTPS"
5. "Failed to locate official game servers with acceptable ping"
6. "You are not logged in to Counter-Strike matchmaking service"
7. "Matchmaking unavailable, retrying..."
8. "Failed to allocate a slot in matchmaking pool"
9. "Failed to connect to the match"
10. "CS Ratings of players in your party are too far apart"
11. "Cannot begin matchmaking because 4-person lobbies are not allowed in this mode"
12. "No Steam logon"
13. "This Steam account is being used in another location"
14. "Steam user ticket is invalid"
15. "Unable to establish a connection with the gameserver"
16. "Your connection to the server has timed out"
17. "Client delta ticks out of order"
18. "Your client is out of date"
19. "Pure server: client file does not match server"
20. "Demo file is incompatible with this game version"
21. "Failed to validate Counter-Strike Match Sharing access code"
22. "FATAL ERROR: Failed to on-demand compile shader"

### D. More how-to and troubleshooting guides — P1 — 45 pages

- **URL pattern:** `/guides/<slug>` (existing).
- **Data source required:** official Valve and Steam Support documentation, release notes, the command dataset and the tools' own tested logic.
- **Quality gate:** same model as the 36 live guides: answer-first summary, sourced body, four FAQs, related tools and guides, published and updated dates. Each must target a query no live guide or tool already owns.
- **Status:** not built. Titles are working titles; a title that states a fact is only kept if the fact is confirmed while writing.

Example titles:

1. How to Report a Player After the Match in CS2
2. How to Report a Steam Profile, Name or Avatar
3. How to Read a Steam Ban Record: What "Days Since Last Ban" Means
4. What Happens After You Report Someone in CS2
5. How to Record Evidence of a Cheater in CS2 Without Breaking Rules
6. How to Share a CS2 Match Code and Demo Link
7. How to Bind Grenades in CS2
8. Jump Throws in CS2: What Works Now
9. How to Use the Grenade Line-Up Crosshair in CS2
10. How to Import a Crosshair Code in CS2
11. How to Set Up a Private Practice Server in CS2
12. How to Play CS2 Offline With Bots
13. How to Open the Console in CS2
14. How to Reset CS2 Settings to Default
15. How to Move Your CS2 Config to a New PC
16. How to Change Your Viewmodel in CS2
17. How to Mute Players in CS2
18. Fix CS2 Friends List or Lobby Invites Not Working
19. Fix CS2 Stuck on the Connecting Screen
20. Fix CS2 Audio Crackling or No Sound
21. Fix CS2 Mouse Input Feeling Delayed
22. Fix CS2 Not Detecting Your Second Monitor or Refresh Rate
23. How to Check Your CS2 Cooldown Status
24. How to Enable Steam Guard Mobile Authenticator for CS2
25. How to Recover a Hijacked Steam Account

### E. Comparison ("X vs Y") guides — P2 — 25 pages

- **URL pattern:** `/guides/<a>-vs-<b>` (existing guides pattern; the live `vac-ban-vs-game-ban` is the template).
- **Data source required:** verified weapon data for weapon comparisons (see family H; those are blocked until it exists), official documentation for mode and system comparisons, the tools' tested formulas for settings comparisons.
- **Quality gate:** a real decision for the reader, a comparison table built from sourced values, and a stated answer. No comparison where the honest answer is "it does not matter". Must not duplicate the stretched-resolution tool or the live VAC-vs-game-ban guide.
- **Status:** not built.

Example titles:

1. M4A4 vs M4A1-S in CS2
2. AK-47 vs M4A4: What Each Side Gets
3. AWP vs SSG 08: When the Cheaper Sniper Is Right
4. USP-S vs P2000
5. Desert Eagle vs R8 Revolver
6. MP9 vs MAC-10
7. AUG vs SG 553
8. Galil AR vs FAMAS
9. Molotov vs Incendiary Grenade
10. Kevlar vs Kevlar + Helmet: When to Skip the Helmet
11. Premier vs Competitive in CS2
12. Wingman vs Competitive
13. In-Game Report vs Steam Profile Report
14. Cooldown vs Ban: What the Difference Means for Your Account
15. Trust Factor vs Prime Status
16. Fullscreen vs Fullscreen Windowed in CS2
17. 400 DPI vs 800 DPI at the Same eDPI
18. Low vs High Sensitivity in CS2
19. Static vs Dynamic Crosshair
20. CS2 vs CS:GO Console Commands: What Changed

### F. Individual settings pages — P2 — 30 pages

Fills the currently empty `settings` sitemap section.

- **URL pattern (proposed):** `/settings/<slug>`.
- **Data source required:** the in-game settings menu of the verified build (exact option names and values), the convar dump for the matching cvar, and release notes for changes. Any performance statement needs a stated test method or is left out.
- **Quality gate:** exact in-game name and menu location; every available value explained; the matching console command linked; no FPS numbers without a documented measurement. Each page must add clearly more than the paragraph the option already gets in the live `cs2-video-settings-explained` and `cs2-audio-settings-guide` guides, otherwise it is not published.
- **Status:** not built. Option names below must be confirmed against the current menu.

Example titles:

1. Boost Player Contrast in CS2: What It Does
2. Multisampling Anti-Aliasing Mode in CS2
3. Global Shadow Quality in CS2
4. Dynamic Shadows in CS2
5. Model / Texture Detail in CS2
6. Texture Filtering Mode in CS2
7. Shader Detail in CS2
8. Particle Detail in CS2
9. Ambient Occlusion in CS2
10. High Dynamic Range in CS2
11. FidelityFX Super Resolution in CS2
12. NVIDIA Reflex Low Latency in CS2
13. Vertical Sync in CS2
14. Display Mode in CS2
15. Refresh Rate in CS2
16. Aspect Ratio in CS2
17. Brightness in CS2
18. EQ Profile in CS2
19. L/R Isolation in CS2
20. Perspective Correction in CS2
21. Max Acceptable Matchmaking Ping in CS2
22. Radar Settings in the CS2 Game Menu

### G. More sensitivity converter pairs — P2 — 15 pages

- **URL pattern:** `/<game>-to-cs2-sensitivity` (existing; five pairs are live: Valorant, Fortnite, PUBG, Overwatch 2, Apex Legends).
- **Data source required:** a sourced yaw value or conversion factor for each game, cross-checked against a second reference, as the live pairs do.
- **Quality gate:** a working, unit-tested converter in both directions; the factor and its source on the page; a statement of what is and is not matched (hipfire 360° distance only). A game with no confirmable factor, or with a non-linear sensitivity slider that cannot be modelled, is not published.
- **Status:** not built. The games below are candidates.

Example titles:

1. Rainbow Six Siege to CS2 Sensitivity Converter
2. Call of Duty: Warzone to CS2 Sensitivity Converter
3. Deadlock to CS2 Sensitivity Converter
4. Marvel Rivals to CS2 Sensitivity Converter
5. The Finals to CS2 Sensitivity Converter
6. Team Fortress 2 to CS2 Sensitivity Converter
7. Battlefield to CS2 Sensitivity Converter
8. Halo Infinite to CS2 Sensitivity Converter
9. Destiny 2 to CS2 Sensitivity Converter
10. Rust to CS2 Sensitivity Converter
11. Escape from Tarkov to CS2 Sensitivity Converter
12. Quake Champions to CS2 Sensitivity Converter
13. Minecraft to CS2 Sensitivity Converter
14. Roblox to CS2 Sensitivity Converter
15. Delta Force to CS2 Sensitivity Converter

### H. Weapon and grenade pages — P2 — 41 pages

- **URL pattern (proposed):** `/weapons/<slug>`.
- **Data source required:** game-file data that the site does **not** hold today: damage, armour penetration, fire rate, magazine size, movement speed, kill reward and recoil data from the game's item definitions for the verified build. The repository currently holds only names, kinds, prices and sides for 44 buy-menu items (`src/tools/gameplay/prices.ts`).
- **Quality gate:** every stat traced to the game files of a named build with a verification date; no numbers copied from third-party databases; price consistent with the buy planner's dataset. Blocked until the data extraction exists.
- **Status:** not built. Count: 34 guns + Zeus x27 + 6 grenades = 41. Armour and the defuse kit are covered by tools and are not planned as pages.

Example titles (names from the live price dataset):

1. AK-47 in CS2: Price, Damage and Role
2. M4A4 in CS2
3. M4A1-S in CS2
4. AWP in CS2
5. SSG 08 in CS2
6. Desert Eagle in CS2
7. USP-S in CS2
8. Glock-18 in CS2
9. P250 in CS2
10. Five-SeveN in CS2
11. Tec-9 in CS2
12. CZ75-Auto in CS2
13. MP9 in CS2
14. MAC-10 in CS2
15. UMP-45 in CS2
16. P90 in CS2
17. Galil AR in CS2
18. FAMAS in CS2
19. AUG in CS2
20. SG 553 in CS2
21. Nova in CS2
22. MAG-7 in CS2
23. XM1014 in CS2
24. Negev in CS2
25. Zeus x27 in CS2
26. Smoke Grenade in CS2
27. Flashbang in CS2
28. HE Grenade in CS2
29. Molotov in CS2
30. Incendiary Grenade in CS2

### I. Glossary terms — P2 — 30 pages

- **URL pattern (proposed):** `/glossary/<term>`.
- **Data source required:** none external for definitions; the economy, timer and callout datasets for worked examples.
- **Quality gate:** this family has the highest thin-page risk. A term is published only if it supports a definition, a worked example from the site's own data and links to the relevant tool or guide, and still clears 250 words. Terms that cannot are folded into one glossary hub page instead and are not counted.
- **Status:** not built.

Example titles:

1. What Is an Eco Round in CS2?
2. What Is a Force Buy?
3. What Is a Full Buy?
4. What Is an Anti-Eco?
5. What Is Loss Bonus?
6. What Is ADR in CS2?
7. What Is a Trade Kill?
8. What Is an Entry Fragger?
9. What Is a Lurker?
10. What Is an AWPer?
11. What Is an IGL?
12. What Is a Default?
13. What Is an Execute?
14. What Is a Retake?
15. What Is a Rotate?
16. What Is Counter-Strafing?
17. What Is a Jiggle Peek?
18. What Is Peeker's Advantage?
19. What Is a Wallbang?
20. What Is a Pop Flash?
21. What Is a One-Way Smoke?
22. What Is a Boost?
23. What Is a Clutch?
24. What Is a Ninja Defuse?
25. What Is a Save Round?

### J. News and patch notes — P2 — 30 pages (planning allowance)

- **URL pattern:** `/news/<slug>` (existing; database content).
- **Data source required:** official Steam announcements for app 730, fetched by the worker (`news.fetch`). No other source.
- **Quality gate (already built):** drafts are generated only from the stored source text; the validator rejects drafts with numbers not found in the source, fewer than 120 words or no "What changed" section; auto-publish is off by default, so each draft waits in review for a human editor; each article links the original post; if Valve edits the source, the article is flagged outdated.
- **Status:** pipeline built; published count in production not confirmed from code. The real number of pages depends on how often Valve posts and cannot be planned exactly; 30 is an allowance, not a forecast.

Example titles. These are real official updates already cited by the command dataset (announcement dates and topics from `src/content/commands/types.ts`); each would be written from the original post:

1. CS2 Update, 22 September 2026: The Crosshair System Rebuilt
2. CS2 Update, 23 September 2026: Pixel Units and New Crosshair Options
3. CS2 Update, 30 September 2026: Crosshair Outline Colour and Grenade Crosshair Changes
4. CS2 Update, 30 January 2026: Config Writing With a Prompt
5. CS2 Update, 21 January 2026: New Jump Code
6. CS2 Update, 4 November 2025: Demo Prediction ("True View")
7. CS2 Update, 14 August 2025: `fps_max` Locked While Connected
8. CS2 Update, 2 July 2025: Buy Binds in Halftime
9. CS2 Update, 20 November 2024: Friendly-Fire Rule Change
10. CS2 Update, 13 November 2024: `tv_delay` and Jump-Throw Preview
11. CS2 Update, 29 October 2024: `cl_showpos` Changes
12. CS2 Update, 19 August 2024: Multi-Action Binds
13. CS2 Update, 25 June 2024: Frame-Rate Sliders
14. CS2 Update, 25 April 2024: Switch Hands and Radar Zoom
15. CS2 Update, 16 February 2024: Telemetry Replaces the Old Net Graph

### K. Grenade lineups — P3 — 105 pages

Fills the currently empty `lineups` sitemap section.

- **URL pattern (proposed):** `/maps/<map>/lineups/<slug>`.
- **Data source required:** **original** lineups, each one thrown and verified in the current build by the site's own team: start position, aim point, throw type, landing spot, and original screenshots or schematics. This material does not exist yet.
- **Quality gate:** verified in-game on a named build with a date; original images only, nothing copied from other lineup sites or videos; re-verified after any map update; start and landing positions named with the site's own callout dataset. A lineup that cannot be re-verified is unpublished.
- **Status:** not built. No lineup data exists in the repository. Count: 7 Active Duty maps × 15 lineups. Reserve maps are out of scope.

Example titles (positions use callout names from the live map dataset; the lineups themselves still have to be created and verified):

1. Mirage: Window Smoke From T Spawn
2. Mirage: Jungle Smoke for an A Execute
3. Mirage: CT Smoke From A Ramp
4. Mirage: Stairs Smoke From Palace
5. Mirage: Market Window Smoke From B Apartments
6. Inferno: CT Smoke From Banana
7. Inferno: Coffins Smoke From Banana
8. Inferno: Library Smoke From Second Mid
9. Inferno: Pit Molotov From Apartments
10. Dust II: Xbox Smoke From T Spawn
11. Dust II: A Cross Smoke From A Long
12. Dust II: B Window Smoke From Upper Tunnels
13. Dust II: CT Mid Smoke From Top Mid
14. Nuke: Outside Smokes From T Roof
15. Nuke: Heaven Smoke From Lobby
16. Ancient: Donut Smoke From A Main
17. Ancient: CT Lane Smoke for an A Execute
18. Anubis: Heaven Smoke From A Main
19. Anubis: B Site Smoke From B Long
20. Cache: Heaven Smoke From B Main

### L. Pro settings — P3 — 30 pages

- **URL pattern (proposed):** `/pro-settings/<player>`; the existing `/pro-settings` becomes the hub and loses its noindex only when verified entries exist.
- **Data source required:** a primary source per player: the player's own published config, their own stream or video showing the settings, or an official team post. Each entry carries a "verified on" date.
- **Quality gate:** primary-source verification is mandatory. Nothing is copied from other settings databases and nothing is guessed. A value with no primary source is shown as "not verified" or the page is not published. Entries older than a set review interval are re-checked or unpublished.
- **Status:** not built. `/pro-settings` shows "0 verified entries published" and is noindex.

Example titles. The players are candidates only; the list must be re-chosen from real demand data and limited to players with a usable primary source:

1. ZywOo CS2 Settings: Sensitivity, Crosshair and Resolution
2. s1mple CS2 Settings
3. NiKo CS2 Settings
4. m0NESY CS2 Settings
5. donk CS2 Settings
6. ropz CS2 Settings
7. dev1ce CS2 Settings
8. Twistzz CS2 Settings
9. EliGE CS2 Settings
10. karrigan CS2 Settings
11. apEX CS2 Settings
12. sh1ro CS2 Settings
13. b1t CS2 Settings
14. frozen CS2 Settings
15. broky CS2 Settings

### M. Localisation — P3 — 100 pages

Fills the currently empty `languages` sitemap section.

- **URL pattern (proposed):** `/<locale>/<path>`. No locale-prefixed routing exists today.
- **Data source required:** human-reviewed translations by a fluent CS2 player for each locale, including in-game terms as that language's client shows them.
- **Quality gate:** no machine translation published unreviewed; reciprocal hreflang between every translated page and its English original; a locale is added to the `locales.enabled` setting only when its batch is complete; translated tools must have translated interface text, not only translated prose; each translated page passes the same crawl gates.
- **Status:** not built. What exists is groundwork only: a `locale` column on database content, a `locales.enabled` setting that defaults to English, a list of planned locale codes, and an admin action that creates an untranslated draft copy. No translated page is public.
- **Count:** 5 locales × 20 pages. The first five planned codes in `src/lib/admin/content.ts` are ru, pt-br, tr, pl and de; the choice of locales and pages must be re-made from real audience data (the first-party analytics record browser language).

Example pages per locale (the 20 candidates, by English title):

1. Home
2. Report a CS2 Player (report assistant)
3. CS2 Report Bot: What They Are and Why They Don't Work
4. Steam Profile Checker
5. VAC Ban Checker
6. SteamID Finder
7. SteamID Converter
8. CS2 Sensitivity Converter
9. eDPI Calculator
10. CS2 Crosshair Generator
11. CS2 Autoexec Generator
12. CS2 Launch Options
13. CS2 Server Status
14. How to Report a Cheater in CS2
15. VAC Ban vs Game Ban
16. CS2 Trust Factor Explained
17. Fix VAC Was Unable to Verify Your Game Session
18. Best CS2 Settings for FPS
19. CS2 Ranks Explained
20. CS2 Console Commands (hub)

---

## Considered and not planned

- **One page per map callout.** The dataset has 342 callouts, each with a one-sentence description. Separate pages would be thin and would compete with the map pages. Callouts stay on `/maps/<slug>`.
- **Pages for the four unavailable tools** (inventory, skin prices, tournament calendar). They stay noindex until a permitted, licensed data source is connected. They are not in this backlog because the blocker is a data licence, not writing.
- **Skin and item price pages.** No licensed price feed is connected; the site does not scrape restricted services.
- **Auto-generated "best settings for `<hardware>`" pages.** No measured benchmark data exists, and the two hardware advisors are already labelled heuristic.

---

## Suggested order of work

1. **A and C first.** Both use data sources the project already has, and both extend sections that are live and passing the crawl.
2. **B** alongside A, since checking candidate commands against the dump produces the removed list as a by-product.
3. **D**, a few guides per batch, chosen from the queries Search Console shows once data exists.
4. **J** continuously, at whatever pace official posts and human review allow.
5. **E, F, G, I** when their specific gates can be met. **H** only after game-file extraction exists.
6. **K, L, M** last: each needs original work or outside reviewers that the project does not have yet.

After each batch: run `npm run seo:crawl`, update the "Live today" table in this file, and move the shipped items out of the backlog. A page counts as delivered only when it is live, indexable and in the sitemap.
