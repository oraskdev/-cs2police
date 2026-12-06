# CS2Police.com — SEO strategy

Status of this document: written against the code on 2026-12-06. Everything in the "as implemented" sections was checked in the source files named next to it. Anything that could not be confirmed in code is marked **not built** or **owner-stated**.

No search volumes appear in this document. Volumes, difficulty and click-through rates must be pulled from Google Search Console, Bing Webmaster Tools or a keyword tool once the site has data; none exist yet and none are estimated here.

---

## 1. Positioning and search intent

**What the site is.** An independent Counter-Strike 2 community toolkit. The lead use case is reporting: check a Steam profile and its VAC / game-ban record, then prepare a clear, private report that the user submits themselves through Steam or in-game. Around that sit free calculators, config builders, a console command reference, map callout pages and sourced guides.

**What the site never claims.** It does not submit, automate or mass-file reports, and it never promises a ban or any outcome. This is stated in the page copy, in `/llms.txt`, in the Discord bot replies and in the `/cs2-report-bot` explainer. It is also a ranking position: people searching "cs2 report bot" get an honest answer (they do not work, and here is what does) instead of a sales page.

**Positioning rules for every page.**

1. Answer first. Each tool, guide, command and map page opens with a summary that answers the query before any explanation.
2. Show the working. Formulas, data dependencies, sources and a "last reviewed" date are on the page.
3. Say "unavailable" instead of guessing. Tools without a data source render an honest unavailable state and are kept out of the index.
4. Independence is stated: not affiliated with Valve, Steam or any law-enforcement body.

**Intent clusters, in priority order.**

| Cluster | What the searcher wants | Where it lands |
|---|---|---|
| Reporting and fair play | How to report a cheater; whether report bots work; what a ban record means | `/report-cs2-player`, `/cs2-report-bot`, `/guides/how-to-report-a-cheater-in-cs2`, `/vac-ban-checker`, `/steam-profile-checker` |
| Steam account utilities | Convert or find a SteamID, check bans, server status, player count | Steam tool pages |
| Settings calculators | A number or a config: sensitivity, eDPI, crosshair, autoexec, binds | Config tool pages |
| Console commands | What one command does, its default and whether it still exists in CS2 | `/commands` and `/commands/<slug>` |
| Troubleshooting | Fix an error message or a performance problem | Troubleshooting guides, `/cs2-error-code-finder` |
| Maps | Callout names for one map | `/maps/<slug>`, callout finder and trainer |
| News | What a Valve update changed | `/news`, `/patch-tracker` |

---

## 2. Keyword → URL map

How this table was built: a script imported the live registries (`src/tools/registry.ts`, `src/content/guides`, `src/content/commands`, `src/content/maps`) and printed slugs, titles and keyword lists. Counts confirmed by that script: 57 tools defined, **51 live**, 6 unavailable; **36 guides**; **150 commands** (150 unique slugs); **10 maps** with 342 callouts in total.

- Tool keywords are the `keywords` array from each tool's metadata, verbatim. The first entry is treated as the primary keyword.
- Guides have no keyword field in the data model (`src/content/guides/types.ts`). Their primary and secondary keywords below are editorial targets derived from each guide's slug and title, and should be corrected against real query data.
- One page per primary keyword. Where a tool and a guide share a topic (for example launch options, crosshair, autoexec, economy), the tool targets the "generator / calculator / checker" query and the guide targets the "how to / explained" query. Watch these pairs for cannibalisation in Search Console.

### 2.1 Static and hub pages (19 in the sitemap)

Source: `STATIC_PAGES` in `src/lib/sitemap.ts`, titles from each `page.tsx` under `src/app/(site)/`.

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/` | cs2police | report cs2 cheaters, cs2 tools, steam profile check | navigational | Home |
| `/tools` | cs2 tools | free cs2 tools, cs2 calculators, cs2 config builders | navigational / tool | Hub: tool directory |
| `/cs2-report-bot` | cs2 report bot | steam report bot, do report bots work, cs2 mass report | informational | Explainer article |
| `/guides` | cs2 guides | cs2 fixes, cs2 settings guides | navigational | Hub: guides |
| `/news` | cs2 news | cs2 patch notes explained, cs2 update summary | informational | Hub: news |
| `/maps` | cs2 map callouts | cs2 active duty maps, cs2 maps list | informational | Hub: maps |
| `/commands` | cs2 console commands | cs2 commands list, cs2 cvars | informational | Hub: command reference |
| `/research` | cs2police research | cs2 player count data, methodology | informational | Aggregate data page |
| `/about` | about cs2police | cs2police methodology, data sources | navigational | Trust page |
| `/contact` | cs2police contact | cs2police support, account appeal | navigational | Trust page |
| `/report-abuse` | report abuse cs2police | report misuse | navigational | Trust page |
| `/privacy` | cs2police privacy | privacy notice | navigational | Legal |
| `/terms` | cs2police terms | terms of use | navigational | Legal |
| `/acceptable-use` | cs2police acceptable use | rules, mass reporting policy | navigational | Legal |
| `/disclaimer` | cs2police disclaimer | not affiliated with valve | navigational | Legal |
| `/refund-policy` | cs2police refund policy | enhanced report payments | transactional (support) | Legal |
| `/security` | cs2police security | vulnerability disclosure | navigational | Trust page |
| `/media-kit` | cs2police media kit | cs2police logo, brand rules | navigational | Press / brand |
| `/embed` | embed cs2 calculator | cs2 calculator widget, edpi calculator iframe | transactional (webmasters) | Embed directory |

Not indexable, listed for completeness: `/pro-settings` (noindex, not in the sitemap), `/signin`, `/lookup/<steamid>`, `/dashboard`, `/cases/*`, `/checkout/*`, `/admin/*`, `/embed/<slug>` (noindex, follow) and `/og`.

### 2.2 Tool pages (51 live, URL pattern `/<slug>`)

#### Tools: Steam & reporting (10)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/report-cs2-player` | report cs2 player | report cs2 cheater, how to report in cs2, cs2 report assistant, report steam profile | tool | Tool: CS2 Report Assistant |
| `/steam-profile-checker` | steam profile checker | steam account checker, check steam profile, steam player check, cs2 player check | tool | Tool: Steam Profile Checker |
| `/vac-ban-checker` | vac checker | vac ban checker, check vac ban, steam vac check, is my account vac banned | tool | Tool: VAC Ban Checker |
| `/steam-game-ban-checker` | game ban checker | steam game ban check, cs2 game ban, check game bans steam | tool | Tool: Steam Game Ban Checker |
| `/steamid-converter` | steamid converter | steam id converter, steamid64 to steamid, steamid3 converter, steam64 id | tool | Tool: SteamID Converter |
| `/steamid-finder` | steamid finder | steam id finder, find steam id, steam id lookup, find steamid64 | tool | Tool: SteamID Finder |
| `/steam-vanity-url-resolver` | steam vanity url resolver | resolve vanity url, steam custom url to steamid, vanity url steam id | tool | Tool: Steam Custom URL Resolver |
| `/cs2-ban-tracker` | cs2 ban tracker | vac ban tracker, steam ban watch, ban notification steam | tool | Tool: Public Ban Change Tracker |
| `/status` | cs2 server status | is cs2 down, cs2 servers down, cs2 matchmaking status, steam status cs2 | informational | Tool: CS2 Server Status |
| `/cs2-player-count` | cs2 player count | cs2 concurrent players, how many people play cs2, counter-strike 2 player count, cs2 steam charts | informational | Tool: CS2 Player Count |

#### Tools: Settings & config (27)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/cs2-sensitivity-converter` | cs2 sensitivity converter | sensitivity converter cs2, convert sensitivity to cs2, cs2 sens converter, csgo to cs2 sensitivity | tool | Tool: CS2 Sensitivity Converter |
| `/edpi-calculator` | edpi calculator | cs2 edpi calculator, what is edpi, edpi cs2, effective dpi calculator | tool | Tool: eDPI Calculator |
| `/cm-360-calculator` | cm 360 calculator | cm/360 cs2, inches per 360 calculator, cm per 360, sensitivity from cm 360 | tool | Tool: cm/360 Calculator |
| `/mouse-dpi-converter` | dpi converter | mouse dpi converter, convert sensitivity to new dpi, 400 dpi to 800 dpi sensitivity, dpi sensitivity calculator | tool | Tool: Mouse DPI Converter |
| `/valorant-to-cs2-sensitivity` | valorant to cs2 sensitivity | valorant to cs2 sens, val to cs2 sens converter, cs2 to valorant sensitivity, valorant sens to cs2 | tool | Tool: Valorant to CS2 Sensitivity |
| `/fortnite-to-cs2-sensitivity` | fortnite to cs2 sensitivity | fortnite to cs2 sens, fortnite sens to cs2, cs2 to fortnite sensitivity, fortnite sensitivity converter cs2 | tool | Tool: Fortnite to CS2 Sensitivity |
| `/pubg-to-cs2-sensitivity` | pubg to cs2 sensitivity | pubg to cs2 sens, pubg sens to cs2, cs2 to pubg sensitivity, pubg sensitivity converter | tool | Tool: PUBG to CS2 Sensitivity |
| `/overwatch-to-cs2-sensitivity` | overwatch to cs2 sensitivity | overwatch 2 to cs2 sens, ow2 to cs2 sensitivity, cs2 to overwatch sensitivity, overwatch sens to cs2 | tool | Tool: Overwatch to CS2 Sensitivity |
| `/apex-to-cs2-sensitivity` | apex to cs2 sensitivity | apex legends to cs2 sens, apex sens to cs2, cs2 to apex sensitivity, is apex sensitivity same as cs2 | tool | Tool: Apex to CS2 Sensitivity |
| `/cs2-zoom-sensitivity-calculator` | cs2 zoom sensitivity | zoom_sensitivity_ratio, cs2 zoom sensitivity calculator, awp sensitivity cs2, cs2 scoped sensitivity | tool | Tool: CS2 Zoom Sensitivity Calculator |
| `/cs2-resolution-calculator` | cs2 resolution calculator | aspect ratio calculator cs2, cs2 resolutions list, 4:3 resolutions cs2, cs2 aspect ratio | tool | Tool: CS2 Resolution Calculator |
| `/cs2-stretched-resolution-calculator` | cs2 stretched resolution | 4:3 stretched cs2, stretched res calculator, cs2 black bars vs stretched, 1280x960 stretched | tool | Tool: CS2 Stretched Resolution Calculator |
| `/cs2-frame-time-calculator` | frame time calculator | fps to ms, ms per frame calculator, refresh rate calculator, fps vs hz cs2 | tool | Tool: CS2 Frame Time Calculator |
| `/cs2-crosshair-generator` | cs2 crosshair generator | cs2 crosshair maker, cs2 crosshair code, cs2 crosshair commands, cs2 crosshair settings, cs2 new crosshair system | tool | Tool: CS2 Crosshair Generator |
| `/cs2-crosshair-code-decoder` | cs2 crosshair code decoder | decode cs2 crosshair code, crosshair code to commands, cs2 crosshair share code, csgo crosshair code not working | tool | Tool: CS2 Crosshair Code Decoder |
| `/cs2-viewmodel-generator` | cs2 viewmodel generator | cs2 viewmodel commands, viewmodel_fov cs2, viewmodel_offset_x, cs2 viewmodel settings, cs2 left hand command | tool | Tool: CS2 Viewmodel Generator |
| `/cs2-autoexec-generator` | cs2 autoexec generator | cs2 autoexec.cfg, cs2 config generator, cs2 autoexec location, how to make autoexec cs2, cs2 cfg folder | tool | Tool: CS2 Autoexec Generator |
| `/cs2-keybind-generator` | cs2 bind generator | cs2 keybind generator, cs2 bind commands, cs2 grenade binds, cs2 jump throw bind, cs2 snap tap bind | tool | Tool: CS2 Keybind Generator |
| `/cs2-buy-binds-generator` | cs2 buy binds | cs2 buy binds generator, cs2 buy commands, cs2 numpad buy binds, cs2 buy bind names, buy vesthelm | tool | Tool: CS2 Buy Binds Generator |
| `/cs2-practice-config-generator` | cs2 practice config | cs2 practice commands, cs2 practice cfg, cs2 grenade practice commands, sv_infinite_ammo cs2, cs2 nade practice config | tool | Tool: CS2 Practice Config Generator |
| `/cs2-launch-options` | cs2 launch options | best cs2 launch options, cs2 launch options fps, cs2 -novid, cs2 -high, cs2 -tickrate, cs2 launch options not working | informational / tool | Tool: CS2 Launch Options Builder |
| `/cs2-radar-settings` | cs2 radar settings | cs2 radar commands, cl_radar_scale, cl_radar_always_centered, cs2 radar zoom, cs2 see whole map radar | tool | Tool: CS2 Radar Settings Builder |
| `/cs2-audio-settings` | cs2 audio settings | cs2 sound settings, cs2 eq profile, cs2 l/r isolation, cs2 perspective correction, snd_headphone_eq, cs2 audio commands | tool | Tool: CS2 Audio Settings Builder |
| `/cs2-fps-optimizer` | cs2 fps boost | cs2 fps optimization, increase fps cs2, cs2 best settings for fps, cs2 low fps fix, cs2 video settings fps | tool | Tool: CS2 FPS Optimization Advisor (heuristic label) |
| `/cs2-hardware-settings-advisor` | cs2 settings for my pc | cs2 system requirements, cs2 recommended settings, can i run cs2, cs2 minimum requirements, cs2 nvidia reflex, cs2 anti-lag 2 | tool | Tool: CS2 Hardware Settings Advisor (heuristic label) |
| `/cs2-config-diff` | cs2 config diff | compare cs2 config, cs2 cfg compare, autoexec compare, cs2 config changes, compare binds cs2 | tool | Tool: CS2 Config Diff |
| `/cs2-console-commands` | cs2 command search | find cs2 command, cs2 command finder, cs2 cvar search, cs2 console command lookup | informational / tool | Tool: CS2 Console Command Search |

#### Tools: Gameplay & practice (13)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/patch-tracker` | cs2 patch notes | cs2 update, cs2 patch tracker, counter-strike 2 release notes, latest cs2 update | informational | Tool: CS2 Patch Tracker |
| `/cs2-economy-calculator` | cs2 economy calculator | cs2 loss bonus, cs2 round money, cs2 kill reward, cs2 economy guide | tool | Tool: CS2 Economy Calculator |
| `/cs2-buy-round-planner` | cs2 buy round planner | cs2 weapon prices, cs2 full buy cost, cs2 force buy, cs2 eco round | tool | Tool: CS2 Buy Round Planner |
| `/cs2-round-timers` | cs2 bomb timer | cs2 round time, cs2 defuse time, cs2 buy time, cs2 molotov duration | informational | Tool: CS2 Round Timers |
| `/cs2-error-code-finder` | cs2 error | vac was unable to verify your game session, failed to reach any official servers, cs2 matchmaking error, cs2 your client is out of date | informational / tool | Tool: CS2 Error Finder |
| `/cs2-demo-metadata-parser` | cs2 demo parser | cs2 dem file, read cs2 demo, cs2 demo info, pbdems2 | tool | Tool: CS2 Demo Header Reader |
| `/cs2-demo-bookmarks` | cs2 demo commands | demo_gototick, cs2 demo tick to time, cs2 demo timestamps, cs2 demoui | tool | Tool: CS2 Demo Bookmarks |
| `/cs2-gameplay-review` | cs2 gameplay review | cs2 self review, how to improve at cs2, cs2 demo review checklist, cs2 improvement tracker | tool | Tool: CS2 Gameplay Review Journal (heuristic label) |
| `/reaction-time-test` | reaction time test | reaction test, click reaction time, reaction speed test, cs2 reaction time | tool | Tool: Reaction Time Test |
| `/cs2-aim-trainer` | cs2 aim trainer | aim trainer, browser aim trainer, gridshot, flick training, mouse accuracy test | tool | Tool: CS2 Aim Trainer |
| `/aim-accuracy-tracker` | aim accuracy tracker | aim progress tracker, aim training stats, track aim improvement, aim trainer history | tool | Tool: Aim Accuracy Tracker |
| `/cs2-map-callouts` | cs2 callouts | cs2 map callouts, callout finder, what is heaven cs2, cs2 callout names, mirage callouts, inferno callouts | informational / tool | Tool: CS2 Map Callouts Finder |
| `/cs2-callout-trainer` | cs2 callout trainer | cs2 interactive map, cs2 callout quiz, learn cs2 callouts, cs2 map quiz, interactive map callouts | tool | Tool: CS2 Callout Trainer |

#### Tools: Skins & economy (1)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/cs2-float-calculator` | cs2 float calculator | cs2 trade up float calculator, cs2 wear ranges, factory new float, trade up contract float | tool | Tool: CS2 Float Calculator |

Six further tools are defined but `status: "unavailable"`; they are noindex, out of the sitemap, not counted and have no target keywords: `faceit-profile-finder`, `faceit-stats`, `cs2-inventory-lookup`, `cs2-inventory-value`, `cs2-skin-price-comparison`, `cs2-tournament-calendar`.

### 2.3 Guides (36, URL pattern `/guides/<slug>`)

#### Guides: Reporting & fair play (2)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/how-to-report-a-cheater-in-cs2` | report cs2 cheater | cs2 report player in game, report steam profile for cheating | informational | Guide: How to Report a Cheater in CS2: In-Game and Steam Steps |
| `/guides/how-to-watch-and-download-cs2-demos` | watch cs2 demo | download cs2 demo, cs2 demo controls | informational | Guide: How to Watch and Download CS2 Demos: Playback and Controls |

#### Guides: Steam account (6)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/vac-ban-vs-game-ban` | difference between vac ban and game ban | is a game ban permanent, vac ban visibility | informational | Guide: VAC Ban vs Game Ban: Differences, Visibility, Permanence |
| `/guides/cs2-trust-factor-explained` | cs2 trust factor | how trust factor works, improve trust factor | informational | Guide: CS2 Trust Factor Explained: Confirmed Facts vs Speculation |
| `/guides/how-to-find-your-steam-id` | find steam id | steamid64, steam id formats | informational | Guide: How to Find Your Steam ID: Every Format and Where to Look |
| `/guides/cs2-cooldowns-and-competitive-bans` | cs2 cooldown | cs2 competitive ban duration, cs2 cooldown levels | informational | Guide: CS2 Cooldowns and Competitive Bans: Levels and Durations |
| `/guides/steam-account-security-for-cs2-players` | steam guard | steam scams cs2, protect steam account | informational | Guide: Steam Account Security for CS2 Players: Scams and Steam Guard |
| `/guides/what-to-do-if-you-are-falsely-banned-or-reported` | falsely banned cs2 | false vac ban, false report cs2 | informational | Guide: Falsely Banned or Reported in CS2? What You Can Actually Do |

#### Guides: Troubleshooting (10)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/fix-vac-was-unable-to-verify-your-game-session` | vac was unable to verify your game session | vac unable to verify fix | informational | Guide: Fix VAC Was Unable to Verify Your Game Session in CS2 |
| `/guides/fix-cs2-packet-loss-and-high-ping` | cs2 packet loss | cs2 high ping fix, cs2 lag | informational | Guide: Fix CS2 Packet Loss and High Ping: Ordered Network Checks |
| `/guides/fix-cs2-stuttering-and-fps-drops` | cs2 stuttering | cs2 fps drops, cs2 stutter fix | informational | Guide: Fix CS2 Stuttering and FPS Drops: Safe Fixes in Order |
| `/guides/fix-cs2-crashing-on-startup` | cs2 crashing on startup | cs2 crash fix, cs2 keeps crashing | informational | Guide: Fix CS2 Crashing on Startup: Safe Steps Before Reinstalling |
| `/guides/fix-cs2-failed-to-reach-any-official-servers` | failed to reach any official servers | cs2 cannot connect to official servers | informational | Guide: Fix CS2 Failed to Reach Any Official Servers Error Safely |
| `/guides/fix-cs2-black-screen-or-wont-launch` | cs2 black screen | cs2 won't launch, cs2 not opening | informational | Guide: Fix CS2 Black Screen or Game Won't Launch: Ordered Steps |
| `/guides/fix-cs2-mic-not-working` | cs2 mic not working | cs2 voice chat not working, cs2 microphone fix | informational | Guide: Fix CS2 Mic Not Working: Steam, Windows and In-Game Checks |
| `/guides/fix-cs2-rubberbanding-and-teleporting` | cs2 rubberbanding | cs2 teleporting, cs2 jitter | informational | Guide: Fix CS2 Rubberbanding and Teleporting: Loss, Jitter, Sub-Tick |
| `/guides/cs2-secure-mode-and-trusted-launch-errors` | cs2 secure mode | cs2 trusted launch, cs2 trusted mode error | informational | Guide: CS2 Secure Mode and Trusted Launch Errors: Causes and Fixes |
| `/guides/how-to-verify-cs2-game-files-and-clean-reinstall` | verify cs2 game files | verify integrity cs2, reinstall cs2 | informational | Guide: How to Verify CS2 Game Files and Do a Clean Reinstall |

#### Guides: Settings & config (7)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/best-cs2-settings-for-fps` | best cs2 settings | cs2 fps settings, cs2 settings for performance | informational | Guide: Best CS2 Settings for FPS: What Each Option Really Costs |
| `/guides/cs2-video-settings-explained` | cs2 video settings | cs2 advanced video settings, cs2 graphics settings | informational | Guide: CS2 Video Settings Explained: Every Advanced Option |
| `/guides/how-to-create-a-cs2-autoexec` | cs2 autoexec | autoexec.cfg cs2, cs2 autoexec location | informational | Guide: How to Create a CS2 Autoexec: Location, Setup and Commands |
| `/guides/cs2-crosshair-settings-guide` | cs2 crosshair settings | cs2 crosshair commands, cs2 crosshair codes | informational | Guide: CS2 Crosshair Settings Guide: Styles, Commands and Codes |
| `/guides/how-to-choose-your-cs2-sensitivity` | cs2 sensitivity | best cs2 sensitivity, cs2 edpi | informational | Guide: How to Choose Your CS2 Sensitivity: eDPI, cm/360 and Zoom |
| `/guides/cs2-stretched-resolution-guide` | cs2 stretched resolution | 4:3 stretched cs2, how to play stretched cs2 | informational | Guide: CS2 Stretched Resolution Guide: 4:3 Setup and Trade-Offs |
| `/guides/cs2-audio-settings-guide` | cs2 audio settings | cs2 sound settings, cs2 eq | informational | Guide: CS2 Audio Settings Guide: EQ, Isolation, Voice and Music |

#### Guides: Performance (4)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/cs2-launch-options-that-still-work` | cs2 launch options | best cs2 launch options, cs2 launch options that work | informational | Guide: CS2 Launch Options That Still Work (and the Dead Ones) |
| `/guides/nvidia-reflex-and-amd-anti-lag-in-cs2` | cs2 nvidia reflex | cs2 anti-lag 2, reflex low latency cs2 | informational | Guide: NVIDIA Reflex and AMD Anti-Lag 2 in CS2: What to Enable |
| `/guides/how-to-show-fps-and-network-stats-in-cs2` | cs2 show fps | cs2 net graph, cs2 telemetry hud | informational | Guide: How to Show FPS and Network Stats in CS2 (Telemetry HUD) |
| `/guides/cs2-sub-tick-explained` | cs2 sub-tick | cs2 subtick, cs2 tick rate | informational | Guide: CS2 Sub-Tick Explained: How It Works and What It Changed |

#### Guides: Gameplay (7)

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/guides/cs2-economy-guide` | cs2 economy | cs2 loss bonus, cs2 kill rewards | informational | Guide: CS2 Economy Guide: Loss Bonus, Kill Rewards and Buy Rounds |
| `/guides/cs2-premier-mode-and-cs-rating-explained` | cs2 premier | cs rating, cs2 premier rating explained | informational | Guide: CS2 Premier Mode and CS Rating Explained (Season Five) |
| `/guides/cs2-ranks-explained` | cs2 ranks | cs2 skill groups, cs2 rank system | informational | Guide: CS2 Ranks Explained: Skill Groups, CS Rating, Profile Rank |
| `/guides/how-to-practice-in-cs2` | cs2 practice mode | cs2 practice commands, cs2 practice routine | informational | Guide: How to Practice in CS2: Practice Mode, Commands, Routine |
| `/guides/cs2-utility-basics` | cs2 utility | cs2 smokes, cs2 grenades guide | informational | Guide: CS2 Utility Basics: Smokes, Flashes, Molotovs and HE Grenades |
| `/guides/cs2-map-callouts-how-to-learn-them` | learn cs2 callouts | cs2 map callouts, cs2 callouts guide | informational | Guide: CS2 Map Callouts: How to Learn Them Fast and Use Them Well |
| `/guides/how-to-review-your-own-cs2-demos` | cs2 demo review | review cs2 demos, how to analyse cs2 demos | informational | Guide: How to Review Your Own CS2 Demos: A 20-Minute Method |

### 2.4 Console commands (150 pages, URL pattern `/commands/<slug>`, plus the hub `/commands`)

Slugs are generated from the console name by `commandSlug()` in `src/content/commands/types.ts` (`cl_crosshair_gap` → `cl-crosshair-gap`, `+jump` → `plus-jump`). Titles come from `commandTitle()` in `src/content/commands/seo.ts`, for example "`<name>`: CS2 Crosshair Setting Explained", shortened to fit 60 characters.

Pattern row:

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/commands/<slug>` | `<console name>` | `<console name>` cs2, `<console name>` default, `<console name>` not working | informational | Command reference entry |

Entries per category (from the dataset): Crosshair 15, Viewmodel 9, HUD & radar 15, Mouse & input 9, Audio 9, Network & performance 12, Binds & config 20, Practice & server 16, Demo & spectating 10, Bots 11, Gameplay & server rules 17, Misc 7. Total 150.

Ten real examples:

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/commands/cl-crosshairstyle` | cl_crosshairstyle | cs2 crosshair style command | informational | Command entry (Crosshair) |
| `/commands/viewmodel-fov` | viewmodel_fov | cs2 viewmodel fov command | informational | Command entry (Viewmodel) |
| `/commands/cl-radar-scale` | cl_radar_scale | cs2 radar zoom command | informational | Command entry (HUD & radar) |
| `/commands/zoom-sensitivity-ratio` | zoom_sensitivity_ratio | cs2 zoom sensitivity command | informational | Command entry (Mouse & input) |
| `/commands/fps-max` | fps_max | cs2 fps cap command | informational | Command entry (Network & performance) |
| `/commands/bind` | bind | cs2 bind command | informational | Command entry (Binds & config) |
| `/commands/plus-jump` | +jump | cs2 jump bind | informational | Command entry (Binds & config) |
| `/commands/sv-cheats` | sv_cheats | sv_cheats 1 cs2 | informational | Command entry (Practice) |
| `/commands/demo-gototick` | demo_gototick | cs2 demo go to tick | informational | Command entry (Demo & spectating) |
| `/commands/bot-kick` | bot_kick | cs2 kick bots command | informational | Command entry (Bots) |

### 2.5 Map pages (10, URL pattern `/maps/<slug>`)

Titles come from `mapSeo()` in `src/content/maps/index.ts`: "`<Map>` Callouts: Every CS2 `<Map>` Callout Explained".

| URL | Primary keyword | Secondary keywords | Intent | Page type |
|---|---|---|---|---|
| `/maps/ancient` | ancient callouts | cs2 ancient callouts, ancient map callouts, ancient callout names | informational | Map callout page (37 callouts, Active Duty) |
| `/maps/anubis` | anubis callouts | cs2 anubis callouts, anubis map callouts, anubis callout names | informational | Map callout page (35 callouts, Active Duty) |
| `/maps/cache` | cache callouts | cs2 cache callouts, cache map callouts, cache callout names | informational | Map callout page (34 callouts, Active Duty) |
| `/maps/dust2` | dust ii callouts | dust 2 callouts, dust2 callouts, cs2 dust ii callouts, dust ii map callouts, dust ii callout names | informational | Map callout page (38 callouts, Active Duty) |
| `/maps/inferno` | inferno callouts | cs2 inferno callouts, inferno map callouts, inferno callout names | informational | Map callout page (30 callouts, Active Duty) |
| `/maps/mirage` | mirage callouts | cs2 mirage callouts, mirage map callouts, mirage callout names | informational | Map callout page (38 callouts, Active Duty) |
| `/maps/nuke` | nuke callouts | cs2 nuke callouts, nuke map callouts, nuke callout names | informational | Map callout page (34 callouts, Active Duty) |
| `/maps/overpass` | overpass callouts | cs2 overpass callouts, overpass map callouts, overpass callout names | informational | Map callout page (31 callouts, reserve) |
| `/maps/train` | train callouts | cs2 train callouts, train map callouts, train callout names | informational | Map callout page (35 callouts, reserve) |
| `/maps/vertigo` | vertigo callouts | cs2 vertigo callouts, vertigo map callouts, vertigo callout names | informational | Map callout page (30 callouts, reserve) |

### 2.6 News (`/news/<slug>`)

News articles live in the database (`ContentItem`, type `NEWS`). The crawl report in `docs/seo-crawl-report.json` (run against a local build on 2026-12-06) shows 0 URLs in `news.xml`. The production count depends on what has been published and cannot be read from the code. Pattern: primary keyword is the update's own name or date ("cs2 update `<date>`"), intent informational, page type news article.

### 2.7 Indexable URL total

19 static + 51 tools + 36 guides + 150 commands + 10 maps = **266** indexable URLs, plus published news. The same figure, 266, is the sitemap URL total recorded in `docs/seo-crawl-report.json`.

---

## 3. Technical SEO as implemented

### 3.1 Metadata and canonicals — `src/lib/seo.ts`

`pageMeta()` is the single metadata builder for public pages. For each page it emits:

- a title (through the root template `%s | CS2Police`, or absolute for the home page) and a description;
- a self-referencing canonical built from `PUBLIC_ORIGIN`;
- `alternates.languages` with `en` and `x-default`, both pointing at the same URL;
- robots `index, follow, max-image-preview:large, max-snippet:-1`, or `noindex, nofollow, nocache` when `noindex` is passed;
- Open Graph (site name, type `website` or `article`, locale `en_US`, published/modified times when given) and a `summary_large_image` Twitter card;
- a per-page social image at `/og?title=<title>`, 1200×630.

`PRIVATE_META` (`noindex, nofollow, nocache`) is exported for private pages; `/signin` uses it.

The root layout (`src/app/layout.tsx`) sets `metadataBase`, `<html lang="en">`, the manifest link, an RSS `<link rel="alternate">` and the Google / Bing verification meta tags when `GOOGLE_SITE_VERIFICATION` / `BING_SITE_VERIFICATION` are set.

### 3.2 Structured data (JSON-LD)

Builders in `src/lib/seo.ts`: `BreadcrumbList`, `FAQPage`, `Organization`, `WebSite`, `SoftwareApplication`, and `Article` / `NewsArticle` (one builder, switched by a `news` flag). Inline in pages: `CollectionPage` with an `ItemList` on `/commands`, an `ItemList` on `/maps`, and `AboutPage` on `/about`.

| Page type | JSON-LD emitted |
|---|---|
| Home | Organization, WebSite, FAQPage |
| Tool (live) | BreadcrumbList, SoftwareApplication (free offer, `dateModified`), FAQPage |
| Tool (unavailable) | BreadcrumbList only |
| Guide | BreadcrumbList, Article, FAQPage when the guide has FAQs (all 36 have 4) |
| Command | BreadcrumbList, Article |
| Map | BreadcrumbList, Article, FAQPage |
| News article | BreadcrumbList, article schema via `articleLd` |
| `/cs2-report-bot` | BreadcrumbList, Article, FAQPage |
| Hubs (`/tools`, `/guides`, `/news`, `/research`) | BreadcrumbList |

`JsonLdScript()` escapes `<` so the JSON cannot break out of the script tag. No `SearchAction` is declared on `WebSite`.

### 3.3 robots.txt — `src/app/robots.ts`

- `User-agent: *` allows `/` and disallows `/admin`, `/dashboard`, `/cases`, `/checkout`, `/lookup/`, `/signin`, `/api/`, `/embed/`, `/og`.
- A second group names AI crawlers explicitly with the same rules, so the policy is visible and easy to change. Eleven user agents are named; the list is the second rule in `src/app/robots.ts`.
- `Sitemap:` points at `/sitemap.xml`; a `Host:` line is included.
- Privacy does not rely on robots.txt: private routes are also noindex and require sign-in.

**To check after launch:** `/og` is disallowed for all user agents, and every page's `og:image` and Twitter image point at `/og?title=…`. Social scrapers that obey robots.txt may not fetch the preview image. Test a URL in the X, Facebook and LinkedIn card debuggers; if previews are blank, allow `/og` in `robots.ts`.

### 3.4 Sitemaps — `src/app/sitemap.xml/route.ts`, `src/app/sitemaps/[name]/route.ts`, `src/lib/sitemap.ts`

- `/sitemap.xml` is a sitemap **index**. Each child is at `/sitemaps/<name>.xml`.
- Nine children, in this order: `pages`, `tools`, `guides`, `news`, `maps`, `commands`, `lineups`, `settings`, `languages`.
- `pages`: the 19 static URLs in section 2.1. `tools`: live tools only, minus any disabled in the admin `tools.overrides` setting. `guides`, `maps`, `commands`: straight from the content datasets with each entry's `updated` date. `news`: published, `noindex: false`, English items from the database.
- `lineups`, `settings` and `languages` return a valid, **empty** `<urlset>`. They are placeholders for sections that have no quality-passed pages yet.
- Each child sets `lastmod`; the index sets each child's `lastmod` to the newest URL in it. Output is capped at 45,000 URLs per child. Responses are cached for 10 minutes. An unknown child name returns 404.

### 3.5 URL normalisation and private-route headers — `src/proxy.ts`

- **Canonical host.** When `PUBLIC_ORIGIN` is an `https://` origin, any request on a different host (www, the platform hostname) gets a single 301 to the canonical host with the path lowercased and the query string kept. Health and readiness endpoints are exempt.
- **Lowercase and trailing slash.** For non-API paths, uppercase letters are lowercased (private areas excepted) and trailing slashes removed, in one 301.
- **Managed redirects.** A redirect map maintained in the admin (`/admin/content/redirects`) is fetched from an internal endpoint and cached for 60 seconds. Entries issue a 301, or `410 Gone` with `X-Robots-Tag: noindex`.
- **Private routes.** `/admin`, `/dashboard`, `/cases`, `/checkout`, `/lookup`, `/signin` and `/api` get `X-Robots-Tag: noindex, nofollow, noarchive` and, except `/api/steam/*`, `Cache-Control: private, no-store`.
- Security headers on every response: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, HSTS on HTTPS. `/embed/*` allows framing (`frame-ancestors *`); everything else sends `X-Frame-Options: DENY`.

### 3.6 llms.txt — `src/app/llms.txt/route.ts`

Plain text, regenerated hourly from the same registries as the site: a one-paragraph description, three "key facts for accurate answers" (not a report bot; ban data is account-wide from Steam's GetPlayerBans API and shown with a fetch timestamp; unavailable data is never estimated), core pages, every live tool by category with its blurb, every guide with its description, and links to the sitemap index and RSS feed. The code comment calls it an experiment, not a ranking mechanism; treat it that way.

### 3.7 RSS — `src/app/news/rss.xml/route.ts`

RSS 2.0 with an Atom self link, the 30 most recent published news items, `utm_source=rss&utm_medium=feed` on item links, 10-minute cache. It is advertised in the root layout and the footer. It is empty until news is published.

### 3.8 Social images — `src/app/og/route.tsx`

Generates a 1200×630 image from the `title` query parameter (cut at 110 characters) with the site mark and tagline. Cached for a day in browsers and a week at shared caches. See the robots note in 3.3.

### 3.9 hreflang and locales — English only

What exists, and nothing more:

- Every `pageMeta()` page declares `hreflang="en"` and `x-default`, both self-referencing.
- `<html lang="en">`, Open Graph locale `en_US`, RSS `<language>en</language>`.
- The database content model has a `locale` column (default `en`) with a unique key on type + slug + locale.
- A setting `locales.enabled` defaults to `["en"]`. A list of planned locale codes exists in `src/lib/admin/content.ts`: ru, pt-br, tr, pl, de, es, fr, zh-cn, uk, sv, fi.
- An admin endpoint creates a translation **draft** for a database content item. The draft is an untranslated copy of the English text.
- Public queries (news list, news sitemap, RSS) filter to `locale: "en"`.

What does not exist: locale-prefixed public routes, translated tool/guide/command/map content, cross-locale hreflang pairs, and any URL in the `languages` sitemap. No translated page is reachable by a visitor today.

### 3.10 Release-blocking crawl — `scripts/seo-crawl.ts` (`npm run seo:crawl`)

Run against a running build (default `http://localhost:3000`; `CRAWL_CANONICAL` sets the origin pages declare). It exits non-zero on any error and writes `docs/seo-crawl-report.json`.

Errors (block release):

- robots.txt: Sitemap directive present; `/admin`, `/dashboard`, `/api/` disallowed; the site is not blocked wholesale.
- Sitemap index is valid XML with child sitemaps; each child is a valid urlset under 50,000 URLs; no duplicate URLs; every URL is on the canonical origin.
- Every sitemap URL: status 200; no noindex in header or meta; title present and unique; description present and unique; self-referencing canonical; exactly one `<h1>`; `<html lang="en…">`; `og:title`, `og:image` and viewport present; at least 250 words of server-rendered text; at least one JSON-LD block and all blocks parse; every `<img>` has `alt`.
- Every internal link found on those pages resolves with 200 and no redirect (sign-in-gated areas are skipped here and checked separately).
- Orphans: every sitemap URL except the home page has at least one inbound internal link from another sitemap page.
- Private routes (`/admin`, `/dashboard`, `/signin`, a checkout, a lookup and a case URL) are noindex and absent from the sitemap.
- An unknown URL returns 404; `/Tools` and `/tools/` return permanent redirects.
- `/llms.txt`, `/news/rss.xml` and `/manifest.webmanifest` return 200 with the expected body.

Warnings (do not block): title over 70 characters; description under 70 or over 170 characters.

Last recorded run (`docs/seo-crawl-report.json`, local origin, 2026-12-06): 266 sitemap URLs, 279 internal link targets, 617 JSON-LD blocks, 0 errors, 12 warnings. This is a local run; repeat it against production after each deploy.

### 3.11 Other mechanisms found in code

- **Admin SEO screen** (`/admin/seo`): content and tool audits with thresholds from `SEO_RULES` (description 110–165 characters, thin tool copy under 250 words, thin content under 300 words, fewer than 3 inbound links), a sitemap inventory, top on-site searches, decaying pages and AI referrals. It states that Search Console and Bing performance data are unavailable because no API is connected.
- **IndexNow**: a worker job `seo.indexnow` submits changed database content URLs when `INDEXNOW_KEY` is set. No route or static file that serves the `<key>.txt` verification file was found, so treat IndexNow as **built but not operational** until the key file is hosted.
- **404 tracking**: a not-found beacon endpoint exists (`/api/t/nf`).

### 3.12 Known gaps found while verifying

1. A tool disabled through the admin `tools.overrides` setting is removed from the sitemap and renders the unavailable state, but its page metadata is still built from the static `status` field, so it stays `index, follow`. Only tools with `status: "unavailable"` in code get noindex. If a tool is disabled for long, set noindex in `generateMetadata` from the override as well.
2. `/og` disallowed in robots.txt (3.3).
3. IndexNow key file not served (3.11).
4. `/pro-settings` is linked from the footer on every page while being noindex. This is acceptable, but it spends internal links on a page that cannot rank until verified entries exist.

---

## 4. GEO / answer-engine optimisation

The aim is to be the page an assistant can quote without being wrong.

| Mechanism | Status | Where |
|---|---|---|
| `/llms.txt` with key facts and a full page list | Built | `src/app/llms.txt/route.ts` |
| AI crawlers named and allowed on public content | Built | `src/app/robots.ts` |
| Answer-first summary under every H1 | Built | `summary` field on tools, guides and commands |
| FAQ blocks with matching FAQPage JSON-LD | Built on tools, guides, maps, home and `/cs2-report-bot` | `faqLd()` |
| Visible sources on each page | Built | `sources` on tools, guides, commands, maps |
| Dated verification | Built | "Last reviewed" date on tools, guides and the command and map hubs; commands show "Verified against CS2 build 1.42.0.1, dated 2026-11-30"; the error dataset records a "checked on" date (`ERRORS_VERIFIED_ON`); weapon prices record `PRICES_VERIFIED_ON` |
| Server-rendered text (no JavaScript needed to read the answer) | Enforced | 250-word check in the crawl |
| AI-referrer tracking | Built | `aiReferrer()` in `src/lib/analytics.ts` |

**AI-referrer tracking in detail.** The first-party page-view beacon classifies the referrer host or `utm_source` as one of nine named assistant products (the `AI_HOSTS` table in `src/lib/analytics.ts`) and stores it on the page view. `channelFor()` puts these visits in an `ai` channel, and the admin SEO screen lists AI referrals. The code comment is explicit that most AI traffic arrives without a referrer, so this undercounts. Report it as a floor, not a total.

**Working rules.**

- Every factual claim about the game carries a source and a date. When a Valve update changes a fact, update the page and its date in the same change.
- State limits in the answer itself (ban data is account-wide; Steam does not disclose the game; nobody outside Valve can see report outcomes).
- Keep one canonical page per question so assistants are not offered two answers.
- Do not publish text whose only purpose is to be scraped. `/llms.txt` lists real pages only.

---

## 5. Internal linking model (as implemented)

- **Header**: Home, Report assistant, Steam profile checker, VAC ban checker, Tools, Guides, News.
- **Footer** (every page): the hubs (`/tools`, `/guides`, `/news`, `/maps`, `/commands`, `/research`), `/cs2-report-bot`, nine tool links (report assistant, profile checker, VAC checker, SteamID converter and finder, crosshair generator, sensitivity converter, server status, patch tracker), all trust and legal pages, `/embed`, `/media-kit`, `/pro-settings`, and machine-readable files (`/sitemap.xml`, `/news/rss.xml`, `/llms.txt`).
- **Hubs**: `/tools` lists every live tool by category; `/guides` lists all guides; `/commands` lists all commands by category and links to the command search tool; `/maps` lists all maps and links to the callout finder and trainer.
- **Breadcrumbs**: visible breadcrumbs plus BreadcrumbList JSON-LD on tools (Home › Tools › tool), guides, commands, maps, news and hubs.
- **Tool → tool**: "Related tools" shows up to six: the tool's declared `related` slugs first, then others from the same category, live tools only (`relatedTools()` in `src/tools/registry.ts`).
- **Guide → tools and guides**: each guide declares `relatedTools` and `relatedGuides`, rendered at the end of the page.
- **Command → commands and tools**: each command lists related commands that exist in the dataset; each command category links to its matching tools (for example Crosshair commands → crosshair generator), filtered to live tools.
- **Map → tools**: each map links to the callout finder, the callout trainer and back to `/maps`.
- **Home**: links to hubs, the report explainer and the patch tracker, with live counts taken from the registries.
- **Enforcement**: the crawl fails on orphans, broken internal links and internal links that redirect. The admin audit flags pages with fewer than 3 inbound links.

Rule for new pages: a page is not finished until its hub lists it and at least two related pages link to it with descriptive anchor text.

---

## 6. Content quality rules

1. **No thin pages.** A sitemap URL with under 250 words of server-rendered text fails the release crawl.
2. **Unavailable tools are not indexed.** `status: "unavailable"` means an honest unavailable state, noindex, no sitemap entry, not counted in any published total. Six tools are in this state today.
3. **Pro settings stays noindex** and out of the sitemap until verified entries exist. Each entry needs a primary source (the player's own config, stream or an official team post) and a "verified on" date. The page currently shows "0 verified entries published".
4. **Empty sections stay empty.** The `lineups`, `settings` and `languages` sitemaps are valid and empty rather than filled with placeholders.
5. **Unique title, description and H1** on every page. Duplicates fail the crawl.
6. **Sources and a review date** on every tool, guide, command and map page.
7. **Commands are checked against the live build dump**, not carried over from CS:GO. A unit test asserts that removed commands (for example `net_graph`, `cl_righthand`, `cl_updaterate`) are absent from the dataset.
8. **Heuristic tools carry a label.** Three tools (`cs2-fps-optimizer`, `cs2-hardware-settings-advisor`, `cs2-gameplay-review`) show a "heuristic output" notice.
9. **News is gated.** Worker drafts come only from official Steam announcements for app 730. A validator rejects drafts whose numbers do not appear in the source, that are under 120 words or that lack a "What changed" section. Auto-publish is off by default (`flag.news_auto_publish: false`), so drafts wait in review for a human. If the source post is edited later, derived articles are flagged as outdated.
10. **No claims about outcomes.** No page promises a ban, a report result or a ranking of a player's guilt.

---

## 7. Off-page and acquisition plan

Status was checked in code. "Built but off" means the code exists and a flag or credential keeps it disabled.

| Asset | Status | Evidence | Owner action |
|---|---|---|---|
| Embeddable calculators at `/embed/<slug>` | **Built** | Seven tools: eDPI, cm/360, DPI converter, sensitivity converter, frame time, float, SteamID converter. Each embed carries a visible attribution link with UTM tags; embeds are noindex and frameable. `/embed` documents the iframe snippet. | Offer to CS2 blogs, team sites, coaching sites and wikis. |
| Media kit | **Built** | `/media-kit` with logo, wordmark and social template files under `public/brand/`. | Link it in every outreach email. |
| Browser extension | **Built, not published** | `extension/` (Manifest V3, `activeTab` only, opens the profile check for the current Steam tab). Store listing needs the owner's developer accounts. | Submit to the Chrome Web Store and Firefox Add-ons. |
| Discord bot | **Built but off** | Slash commands `/steamcheck`, `/report`, `/edpi`, `/tools`; replies are ephemeral. Disabled until `flag.discord` is on and the public key is set. The command-registration script named in the code comment (`scripts/register-discord.ts`) is **not in the repository**. | Create the app, register commands, set credentials, enable the flag. |
| Telegram bot | **Built but off** | Opt-in `/start` / `/stop` subscription to update posts. Disabled until `flag.telegram` is on and a token is set. | Same as above. |
| RSS feed | **Built** | `/news/rss.xml`. Empty until news is published. | Submit to feed directories once there are items. |
| PWA | **Built** | Web manifest with shortcuts, service worker with offline fallback, install start URL tagged `utm_source=pwa`. | None. |
| Share links | **Built** | Share button on tools adds `utm_source=share`. | None. |
| Social post drafts | **Built as a queue** | A worker job (`social.draft`) writes post drafts to an approval queue; nothing is posted without approved credentials. | Review and post manually. |
| Original data page | **Built** | `/research`: sampled player counts and thresholded aggregate usage. | Pitch as a citable source once it has history. |
| Email newsletter | **Not built** | Email exists for account notifications only, and that flag is off by default. | — |
| Public API / data downloads | **Not built** | — | — |

**Outreach the owner can run.**

1. **Embeds first.** Email sites that already explain eDPI or sensitivity without a calculator. Offer the iframe; the attribution link is the ask.
2. **"Report bot" correction outreach.** Forum threads, Steam guides and YouTube descriptions that recommend report bots: offer `/cs2-report-bot` as the sourced explanation of why they do not work.
3. **Community answers.** Answer real questions on Reddit, Steam discussions and Discord servers with the direct answer in the reply and one link to the matching tool or command page. No link drops.
4. **Creators and coaches.** Offer the crosshair generator, callout trainer and practice config generator as free resources for video descriptions.
5. **Server and community admins.** The Discord bot, once enabled, is a reason for a community to add the site.
6. **Resource-page link building.** Wikis and "useful CS2 links" pages; lead with the command reference and SteamID tools.
7. **Extension stores.** A listed extension is a durable branded link and a discovery surface.
8. **Press.** Pitch the honest-reporting angle with the media kit to esports and gaming news sites.

Never buy links, trade links in bulk, or seed fake reviews. The site's position depends on being the trustworthy option.

---

## 8. Measurement

| Tool | State | Notes |
|---|---|---|
| Google Search Console | **Owner-stated:** DNS verification record added; pending the owner pressing Verify | Code also supports a meta-tag token via `GOOGLE_SITE_VERIFICATION`. No Search Console API is connected, so the admin shows impressions, clicks and index coverage as unavailable. |
| Bing Webmaster Tools | **Owner-stated:** DNS verification record added; pending Verify | Meta-tag token supported via `BING_SITE_VERIFICATION`. No API connected. |
| Google tag | Loads when `GTM_ID` is set and valid | Public pages only: never on admin, dashboard, cases, checkout, lookup, sign-in or embeds. Skipped when the browser sends Global Privacy Control or Do Not Track (`src/lib/gtag.ts`). |
| Microsoft Clarity | Loads when `CLARITY_ID` is set and valid | Same guards as the Google tag. |
| First-party analytics | Built, in the admin | Cookieless page-view beacon (`/api/t/pv`): path with private identifiers stripped, referrer host, UTM tags, device class, browser language, coarse country from an edge header, a visitor hash, bot flag and AI referrer. Honours DNT and GPC. Controlled by `flag.analytics`. |

**After pressing Verify:** submit `/sitemap.xml` in both consoles, then check that all nine child sitemaps are read and that the three empty ones are accepted without errors.

**What to track** (no targets are set here because there is no baseline yet):

- Index coverage by sitemap section: indexed against submitted for tools, guides, commands, maps.
- Impressions, clicks and average position by page group and by the primary keyword in section 2.
- Queries where two of our URLs alternate (cannibalisation between a tool and its guide).
- Tool usage, from first-party events (`/api/t/event`).
- Referrals by channel, including `ai`, `embed`, `community` and `rss`.
- Embed installs: distinct referrer hosts with `utm_medium=embed`.
- 404 hits, to find broken inbound links worth redirecting.

Set numeric targets at day 30, once four weeks of Search Console data exist.

---

## 9. 30 / 60 / 90-day plan

### Days 1–30: get indexed and measured

- Press Verify in Search Console and Bing; submit `/sitemap.xml`.
- Run `npm run seo:crawl` against production with `CRAWL_CANONICAL` set; fix any error before anything else.
- Test social previews for the home page, one tool and one guide. If images are missing, allow `/og` in robots.
- Decide on IndexNow: host the key file or leave the key unset.
- Fix the disabled-tool noindex gap (3.12, item 1) if any tool is going to be disabled.
- Publish the first reviewed news items so `/news`, the news sitemap and the RSS feed are not empty.
- Start embed outreach to the first 20 sites; submit the browser extension to the stores.
- Record the baseline at day 30: indexed pages per section, impressions, clicks, top queries.

### Days 31–60: fix what the data shows and start the P1 backlog

- Rewrite titles and descriptions for pages with impressions and low click-through, starting with the 12 crawl warnings.
- Resolve tool-versus-guide cannibalisation pairs found in query data: differentiate titles or consolidate.
- Replace the editorial guide keywords in section 2.3 with the queries each guide really receives.
- Ship the first P1 batch from `CONTENT_BACKLOG.md` (command expansion and error-message pages), each batch passing the crawl.
- Enable the Discord bot if the owner wants it (register commands, set credentials, flip the flag).
- Run the "report bot" correction outreach.

### Days 61–90: scale what works

- Continue P1 batches; begin P2 families whose data source is ready.
- Publish the first sourced data note from `/research` if it has enough history to say something true.
- Review AI-referral and embed-referral reports; double down on the page types that get cited.
- Re-verify every dated fact after any Valve update in the window; update "last reviewed" dates only when a review actually happened.
- Day-90 review: indexed against submitted per section, growth against the day-30 baseline, backlog throughput, and a decision on which P2/P3 families to fund next.
