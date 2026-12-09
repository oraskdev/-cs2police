import type { ToolCategory } from "../types";
export type FieldSpec={label:string;initial:number;min:number;max:number;step:number};
export type ExpansionSpec={slug:string;name:string;cat:ToolCategory;summary:string;mode:string;fields?:FieldSpec[];formula?:string;reason?:string;source?:string[];heuristic?:boolean;recordType?:string;testType?:string;linkType?:string;dateType?:string;items?:string[]};
export const EXPANSION: ExpansionSpec[] = [
  {
    "slug": "cs2-premier-rating-calculator",
    "name": "CS2 Premier Rating Calculator",
    "cat": "gameplay",
    "summary": "Project a Premier rating from your current rating and the win/loss amounts shown by the game.",
    "mode": "calc",
    "fields": [
      {
        "label": "Current rating",
        "initial": 15000,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Points for a win",
        "initial": 300,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Points lost per loss",
        "initial": 300,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Expected wins",
        "initial": 3,
        "min": 0,
        "max": 1000,
        "step": 1
      },
      {
        "label": "Expected losses",
        "initial": 2,
        "min": 0,
        "max": 1000,
        "step": 1
      }
    ],
    "formula": "Current rating + wins × gain − losses × loss. This is a scenario, not Valve's prediction."
  },
  {
    "slug": "faceit-elo-calculator",
    "name": "FACEIT Elo Calculator",
    "cat": "gameplay",
    "summary": "Estimate your future FACEIT Elo using the points you expect to gain or lose and compare your current skill level.",
    "mode": "calc",
    "fields": [
      {
        "label": "Current Elo",
        "initial": 1200,
        "min": 100,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Win gain",
        "initial": 25,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Loss cost",
        "initial": 25,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Wins",
        "initial": 5,
        "min": 0,
        "max": 1000,
        "step": 1
      },
      {
        "label": "Losses",
        "initial": 2,
        "min": 0,
        "max": 1000,
        "step": 1
      }
    ],
    "formula": "User-entered match changes are applied linearly. FACEIT adjusts points by match expectations; actual changes can differ.",
    "source": [
      "FACEIT CS2 Elo and skill levels",
      "https://support.faceit.com/hc/en-us/articles/10525200579740-FACEIT-CS2-Elo-and-skill-levels"
    ]
  },
  {
    "slug": "cs2-rank-comparison",
    "name": "CS2 Rank Comparison",
    "cat": "gameplay",
    "summary": "Compare two Premier ratings and two FACEIT Elo values side by side without inventing a conversion between ranking systems.",
    "mode": "calc",
    "fields": [
      {
        "label": "Player A Premier rating",
        "initial": 15000,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Player B Premier rating",
        "initial": 18000,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Player A FACEIT Elo",
        "initial": 1200,
        "min": 100,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Player B FACEIT Elo",
        "initial": 1800,
        "min": 100,
        "max": 1000000,
        "step": 1
      }
    ],
    "formula": "Rating difference is subtraction. FACEIT levels use the published thresholds; Premier is not converted into FACEIT Elo.",
    "source": [
      "FACEIT skill levels",
      "https://support.faceit.com/hc/en-us/articles/10525200579740-FACEIT-CS2-Elo-and-skill-levels"
    ]
  },
  {
    "slug": "cs2-kd-calculator",
    "name": "CS2 K/D Ratio Calculator",
    "cat": "gameplay",
    "summary": "Calculate kills per death and kill differential from your own match or season totals.",
    "mode": "calc",
    "fields": [
      {
        "label": "Kills",
        "initial": 22,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Deaths",
        "initial": 18,
        "min": 0,
        "max": 1000000,
        "step": 1
      }
    ],
    "formula": "K/D = kills ÷ deaths. With zero deaths the finite ratio is undefined."
  },
  {
    "slug": "cs2-hltv-rating-estimator",
    "name": "CS2 HLTV Rating Estimator",
    "cat": "gameplay",
    "summary": "Estimate an explicitly versioned HLTV-style performance rating.",
    "mode": "pending",
    "reason": "A reproducible, sourced rating formula and the required round-level input fields must be confirmed. No invented current HLTV rating."
  },
  {
    "slug": "cs2-adr-calculator",
    "name": "CS2 ADR Calculator",
    "cat": "gameplay",
    "summary": "Calculate average damage per round using match damage and rounds played.",
    "mode": "calc",
    "fields": [
      {
        "label": "Total damage",
        "initial": 1850,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Rounds played",
        "initial": 24,
        "min": 1,
        "max": 10000,
        "step": 1
      }
    ],
    "formula": "ADR = damage ÷ rounds played."
  },
  {
    "slug": "cs2-kast-calculator",
    "name": "CS2 KAST Calculator",
    "cat": "gameplay",
    "summary": "Calculate the percentage of rounds with a kill, assist, survival or traded death.",
    "mode": "calc",
    "fields": [
      {
        "label": "Rounds meeting at least one KAST condition",
        "initial": 18,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Rounds played",
        "initial": 24,
        "min": 1,
        "max": 10000,
        "step": 1
      }
    ],
    "formula": "KAST = qualifying rounds ÷ all rounds × 100. Count each qualifying round only once."
  },
  {
    "slug": "cs2-headshot-percentage-calculator",
    "name": "CS2 Headshot Percentage Calculator",
    "cat": "gameplay",
    "summary": "Calculate the share of kills that were headshot kills.",
    "mode": "calc",
    "fields": [
      {
        "label": "Headshot kills",
        "initial": 12,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Total kills",
        "initial": 20,
        "min": 1,
        "max": 1000000,
        "step": 1
      }
    ],
    "formula": "Headshot percentage = headshot kills ÷ total kills × 100."
  },
  {
    "slug": "cs2-win-rate-calculator",
    "name": "CS2 Win Rate Calculator",
    "cat": "gameplay",
    "summary": "Calculate match win rate including draws and see how many results are in your sample.",
    "mode": "calc",
    "fields": [
      {
        "label": "Wins",
        "initial": 55,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Losses",
        "initial": 40,
        "min": 0,
        "max": 1000000,
        "step": 1
      },
      {
        "label": "Draws",
        "initial": 5,
        "min": 0,
        "max": 1000000,
        "step": 1
      }
    ],
    "formula": "Win rate = wins ÷ all matches, including draws."
  },
  {
    "slug": "cs2-match-statistics-dashboard",
    "name": "CS2 Personal Match Statistics Dashboard",
    "cat": "gameplay",
    "summary": "Build a private local match log from your own kills, deaths, damage, rounds and results. View aggregate K/D, ADR and win rate.",
    "mode": "records",
    "recordType": "matches",
    "formula": "Totals are summed across saved matches. ADR uses total damage / total rounds."
  },
  {
    "slug": "cs2-skin-price-comparison",
    "name": "CS2 Skin Price Comparison",
    "cat": "economy",
    "summary": "Compare your own marketplace offers including fees and optionally look up the cached Skinport reference for an item.",
    "mode": "prices",
    "formula": "Compare all-in quoted prices in the same currency; Skinport reference is a separate cached source.",
    "source": [
      "Skinport API",
      "https://docs.skinport.com/"
    ]
  },
  {
    "slug": "cs2-trade-up-calculator",
    "name": "CS2 Trade-Up Cost Calculator",
    "cat": "economy",
    "summary": "Calculate the input cost and break-even net sale price for a skin trade-up. Does not predict the output item or odds.",
    "mode": "calc",
    "fields": [
      {
        "label": "Number of inputs",
        "initial": 10,
        "min": 1,
        "max": 10,
        "step": 1
      },
      {
        "label": "Average input price (USD)",
        "initial": 2.5,
        "min": 0,
        "max": 100000,
        "step": 0.01
      },
      {
        "label": "Other costs (USD)",
        "initial": 0,
        "min": 0,
        "max": 100000,
        "step": 0.01
      },
      {
        "label": "Sale fee %",
        "initial": 10,
        "min": 0,
        "max": 99,
        "step": 0.1
      }
    ],
    "formula": "Cost = quantity × average cost + other costs. Break-even gross = cost / (1 − fee rate). No purchase or profit recommendation."
  },
  {
    "slug": "steam-market-fee-calculator",
    "name": "Steam Market Fee Calculator",
    "cat": "economy",
    "summary": "Estimate the Steam buyer fee, publisher fee and total from a seller-receives amount.",
    "mode": "calc",
    "fields": [
      {
        "label": "Seller receives (USD)",
        "initial": 10,
        "min": 0.01,
        "max": 100000,
        "step": 0.01
      },
      {
        "label": "Steam fee %",
        "initial": 5,
        "min": 0,
        "max": 100,
        "step": 0.1
      },
      {
        "label": "CS2 publisher fee %",
        "initial": 10,
        "min": 0,
        "max": 100,
        "step": 0.1
      }
    ],
    "formula": "Estimate using the seller amount, whole cents and a 1-cent minimum for each nonzero fee. Confirm actual totals in Steam.",
    "source": [
      "Steam Community Market FAQ",
      "https://help.steampowered.com/en/faqs/view/61f0-72b7-9a18-c70b"
    ]
  },
  {
    "slug": "cs2-skin-wear-checker",
    "name": "CS2 Skin Wear Eligibility Checker",
    "cat": "economy",
    "summary": "Check which exterior grades can exist within a particular skin's minimum and maximum float range.",
    "mode": "calc",
    "fields": [
      {
        "label": "Skin minimum float",
        "initial": 0.06,
        "min": 0,
        "max": 1,
        "step": 0.001
      },
      {
        "label": "Skin maximum float",
        "initial": 0.8,
        "min": 0,
        "max": 1,
        "step": 0.001
      }
    ],
    "formula": "A wear grade is possible if the skin range intersects its wear interval. For a single float or output float use the existing float calculator.",
    "source": [
      "CS2 float calculator",
      "https://cs2police.com/cs2-float-calculator"
    ]
  },
  {
    "slug": "cs2-case-hardened-pattern-database",
    "name": "CS2 Case Hardened Pattern Database",
    "cat": "economy",
    "summary": "Search verified pattern classifications for specific weapon finishes.",
    "mode": "pending",
    "reason": "Licensed or independently collected pattern-index classifications and images are not available."
  },
  {
    "slug": "cs2-doppler-phase-checker",
    "name": "CS2 Doppler Phase Visual Checker",
    "cat": "economy",
    "summary": "Identify Doppler phases using verified paint-kit references.",
    "mode": "pending",
    "reason": "Requires an authoritative paint-kit and phase mapping plus permitted reference images."
  },
  {
    "slug": "cs2-sticker-catalog",
    "name": "CS2 Sticker Catalog",
    "cat": "economy",
    "summary": "Search stickers, collections and item images.",
    "mode": "pending",
    "reason": "A complete, licensed and maintained sticker catalog has not been integrated."
  },
  {
    "slug": "cs2-skin-portfolio-profit-calculator",
    "name": "CS2 Skin Portfolio Profit Calculator",
    "cat": "economy",
    "summary": "Calculate net proceeds and realized or hypothetical profit from your entered purchase and sale amounts.",
    "mode": "calc",
    "fields": [
      {
        "label": "Total purchase cost (USD)",
        "initial": 100,
        "min": 0.01,
        "max": 1000000,
        "step": 0.01
      },
      {
        "label": "Gross sale amount (USD)",
        "initial": 125,
        "min": 0,
        "max": 1000000,
        "step": 0.01
      },
      {
        "label": "Selling fee %",
        "initial": 10,
        "min": 0,
        "max": 100,
        "step": 0.1
      },
      {
        "label": "Other costs (USD)",
        "initial": 0,
        "min": 0,
        "max": 100000,
        "step": 0.01
      }
    ],
    "formula": "Net = sale × (1 − fee%) − costs. ROI = profit ÷ total cost."
  },
  {
    "slug": "cs2-skin-price-history",
    "name": "CS2 Personal Skin Price History",
    "cat": "economy",
    "summary": "Record your own dated price observations and chart the change over time. No historical market feed is implied.",
    "mode": "records",
    "recordType": "history",
    "formula": "History uses only your locally entered observations; change is last minus first."
  },
  {
    "slug": "cs2-loadout-budget-builder",
    "name": "CS2 Skin Loadout Budget Builder",
    "cat": "economy",
    "summary": "Build a custom cosmetic shopping list with your own quoted prices and see whether it fits your budget.",
    "mode": "records",
    "recordType": "budget",
    "formula": "Sum of entered item prices; remaining budget = budget − sum."
  },
  {
    "slug": "cs2-hardware-fps-estimator",
    "name": "CS2 Hardware FPS Scenario Calculator",
    "cat": "config",
    "summary": "Estimate a hypothetical FPS change using your measured baseline and assumed percentage change. This is not a benchmark database.",
    "mode": "calc",
    "fields": [
      {
        "label": "Measured baseline FPS",
        "initial": 240,
        "min": 1,
        "max": 10000,
        "step": 1
      },
      {
        "label": "Assumed improvement %",
        "initial": 15,
        "min": -99,
        "max": 500,
        "step": 0.1
      }
    ],
    "formula": "Projected FPS = baseline × (1 + change/100). Frame time = 1000 ÷ FPS. Hardware alone cannot establish real performance.",
    "heuristic": true
  },
  {
    "slug": "cs2-bottleneck-calculator",
    "name": "CS2 CPU vs GPU Frame-Time Estimator",
    "cat": "config",
    "summary": "Compare measured CPU and GPU frame times to see which is the slower stage in your benchmark.",
    "mode": "calc",
    "fields": [
      {
        "label": "Measured CPU frame time (ms)",
        "initial": 4,
        "min": 0.01,
        "max": 1000,
        "step": 0.01
      },
      {
        "label": "Measured GPU frame time (ms)",
        "initial": 5,
        "min": 0.01,
        "max": 1000,
        "step": 0.01
      }
    ],
    "formula": "Under a simplified overlapping pipeline, slower stage ≈ max(CPU,GPU). This is not a universal hardware compatibility score.",
    "heuristic": true
  },
  {
    "slug": "cs2-ping-test",
    "name": "CS2 Browser Latency Test",
    "cat": "config",
    "summary": "Measure round-trip HTTP latency to CS2Police, not to a Valve game server. Compare repeated samples for network troubleshooting.",
    "mode": "network",
    "formula": "Median and range of successful same-origin uncached HTTP round trips. Includes server and browser overhead."
  },
  {
    "slug": "cs2-packet-loss-test",
    "name": "CS2 Browser Connection Reliability Test",
    "cat": "config",
    "summary": "Measure failed HTTP requests and latency variation to this website. Browsers cannot measure raw CS2 UDP packet loss.",
    "mode": "network",
    "formula": "Failed requests / attempted requests is an HTTP request failure rate, not game packet loss."
  },
  {
    "slug": "cs2-refresh-rate-test",
    "name": "CS2 Refresh Rate Test",
    "cat": "config",
    "summary": "Estimate browser animation refresh frequency from requestAnimationFrame intervals.",
    "mode": "browser",
    "testType": "refresh",
    "formula": "Median frame interval converted to frames per second. Browser throttling and display settings affect the result."
  },
  {
    "slug": "mouse-polling-rate-test",
    "name": "Mouse Event Rate Test",
    "cat": "config",
    "summary": "Estimate the browser-delivered pointer event rate while you move the mouse. It is not a direct USB polling-rate measurement.",
    "mode": "browser",
    "testType": "mouse",
    "formula": "Median pointer event interval converted to Hz; the browser may coalesce or throttle events."
  },
  {
    "slug": "mouse-click-speed-test",
    "name": "Mouse Click Speed Test",
    "cat": "gameplay",
    "summary": "Measure clicks per second in a timed five-second browser test.",
    "mode": "browser",
    "testType": "click",
    "formula": "Count physical pointer-down events during five seconds and divide by five."
  },
  {
    "slug": "gaming-keyboard-response-test",
    "name": "Gaming Keyboard Response Test",
    "cat": "config",
    "summary": "Check which keyboard keys the browser receives and measure the intervals between deliberate key presses. Hardware input latency is not measured.",
    "mode": "browser",
    "testType": "keyboard",
    "formula": "Count non-repeating keyboard events and calculate the median interval. No system or hardware latency claim."
  },
  {
    "slug": "cs2-fps-cap-calculator",
    "name": "CS2 FPS Cap Calculator",
    "cat": "config",
    "summary": "Compare your measured FPS to a chosen cap and display refresh rate, then calculate the frame-time budget.",
    "mode": "calc",
    "fields": [
      {
        "label": "Measured FPS",
        "initial": 300,
        "min": 1,
        "max": 10000,
        "step": 1
      },
      {
        "label": "Target FPS cap",
        "initial": 240,
        "min": 1,
        "max": 10000,
        "step": 1
      },
      {
        "label": "Monitor Hz",
        "initial": 240,
        "min": 1,
        "max": 1000,
        "step": 1
      }
    ],
    "formula": "Frame time = 1000 / FPS; a cap cannot increase measured performance."
  },
  {
    "slug": "cs2-network-troubleshooting",
    "name": "CS2 Network Troubleshooting Wizard",
    "cat": "config",
    "summary": "Work through a practical troubleshooting checklist for connection stability without modifying your network or game.",
    "mode": "checklist",
    "items": [
      "Compare wired and Wi-Fi connections if available",
      "Check whether downloads or cloud sync are using bandwidth",
      "Review in-game network telemetry and server region",
      "Compare symptoms across two servers",
      "Run the browser latency test and record the result",
      "Restart the game or router only if safe to do so",
      "Contact the ISP or server provider if the issue persists"
    ],
    "formula": "Checked steps are saved only for this browser session. The checklist does not diagnose an ISP fault."
  },
  {
    "slug": "cs2-grenade-lineup-finder",
    "name": "CS2 Interactive Grenade Lineup Finder",
    "cat": "gameplay",
    "summary": "Find map-specific grenade lineups with starting positions and aim references.",
    "mode": "pending",
    "reason": "Requires verified current map lineups, diagrams and throw instructions."
  },
  {
    "slug": "cs2-smoke-lineup-trainer",
    "name": "CS2 Smoke Lineup Trainer",
    "cat": "gameplay",
    "summary": "Practice verified smoke lineup locations for each map.",
    "mode": "pending",
    "reason": "Needs an independently verified lineup dataset and visual references."
  },
  {
    "slug": "cs2-flashbang-lineup-trainer",
    "name": "CS2 Flashbang Lineup Trainer",
    "cat": "gameplay",
    "summary": "Practice current flashbang lineup locations and intended effects.",
    "mode": "pending",
    "reason": "Needs a reviewed lineup dataset with valid map geometry and visual references."
  },
  {
    "slug": "cs2-spray-pattern-trainer",
    "name": "CS2 Spray Pattern Trainer",
    "cat": "gameplay",
    "summary": "Practice representative recoil patterns in a browser trainer.",
    "mode": "pending",
    "reason": "Requires current, validated CS2 recoil pattern data and a tested simulation."
  },
  {
    "slug": "cs2-recoil-control-trainer",
    "name": "CS2 Recoil Control Trainer",
    "cat": "gameplay",
    "summary": "Practice recoil compensation with verified weapon pattern sequences.",
    "mode": "pending",
    "reason": "Requires recoil pattern data and calibrated practice mechanics; generic aim trainer is already available."
  },
  {
    "slug": "cs2-weapon-damage-calculator",
    "name": "CS2 Weapon Damage Scenario Calculator",
    "cat": "gameplay",
    "summary": "Calculate hits needed from an observed effective damage value and remaining health, without simulating undocumented weapon modifiers.",
    "mode": "calc",
    "fields": [
      {
        "label": "Remaining health",
        "initial": 100,
        "min": 1,
        "max": 100,
        "step": 1
      },
      {
        "label": "Observed effective damage per hit",
        "initial": 35,
        "min": 0.1,
        "max": 1000,
        "step": 0.1
      }
    ],
    "formula": "Hits needed = ceil(health / effective damage). Enter damage after armor, range and other modifiers."
  },
  {
    "slug": "cs2-wallbang-reference",
    "name": "CS2 Wall Penetration Reference",
    "cat": "gameplay",
    "summary": "Compare verified in-game penetration examples by map and material.",
    "mode": "pending",
    "reason": "Current map/material data and tested damage examples are required; no fabricated penetration values."
  },
  {
    "slug": "cs2-weapon-comparison",
    "name": "CS2 Weapon Comparison",
    "cat": "gameplay",
    "summary": "Compare two in-game buy-menu items by price, category and side using the existing reviewed CS2 price data.",
    "mode": "weapons",
    "formula": "Uses the repository's existing CS2 buy-menu price table. Damage and recoil are not included.",
    "source": [
      "Valve CS2 weapon data mirror",
      "https://github.com/SteamDatabase/GameTracking-CS2/blob/master/game/csgo/pak01_dir/scripts/weapons.vdata"
    ]
  },
  {
    "slug": "cs2-counter-strafe-trainer",
    "name": "CS2 Counter-Strafe Timing Trainer",
    "cat": "gameplay",
    "summary": "Practice alternating A and D releases and presses in a browser rhythm drill. It does not send input to CS2 or simulate movement physics.",
    "mode": "browser",
    "testType": "strafe",
    "formula": "Measures elapsed time between releasing one direction and pressing the opposite direction."
  },
  {
    "slug": "cs2-practice-routine-generator",
    "name": "CS2 Daily Practice Routine Generator",
    "cat": "gameplay",
    "summary": "Choose your time budget and focus area to generate a structured practice session.",
    "mode": "routine",
    "formula": "Allocates a user-selected number of minutes among warm-up, drills and review."
  },
  {
    "slug": "steam-scam-link-checker",
    "name": "Steam Scam Link Checker",
    "cat": "steam",
    "summary": "Check a URL for suspicious hostname patterns, embedded credentials and lookalike Steam domains without opening it. This cannot establish that a site is safe.",
    "mode": "link",
    "linkType": "scam",
    "formula": "Local URL parsing; only exact HTTPS Steam-owned hostnames are recognized. No reputation scan."
  },
  {
    "slug": "steam-profile-link-validator",
    "name": "Steam Profile Link Validator",
    "cat": "steam",
    "summary": "Validate a Steam profile URL or SteamID and display its canonical form using the existing Steam identifier parser.",
    "mode": "link",
    "linkType": "profile",
    "formula": "Syntax validation only. This does not prove that a Steam account exists."
  },
  {
    "slug": "steam-account-age-calculator",
    "name": "Steam Account Age Calculator",
    "cat": "steam",
    "summary": "Calculate the elapsed age from an account creation date you obtained from your own profile or a public Steam lookup.",
    "mode": "date",
    "dateType": "age",
    "formula": "Elapsed full days from the entered UTC date to today."
  },
  {
    "slug": "steam-level-xp-calculator",
    "name": "Steam Level XP Calculator",
    "cat": "steam",
    "summary": "Calculate XP needed between two Steam levels using the standard level-band progression.",
    "mode": "calc",
    "fields": [
      {
        "label": "Starting level",
        "initial": 10,
        "min": 0,
        "max": 10000,
        "step": 1
      },
      {
        "label": "Target level",
        "initial": 20,
        "min": 0,
        "max": 10000,
        "step": 1
      }
    ],
    "formula": "Each level costs 100 × (floor(current level / 10) + 1) XP. Uses whole levels, not partially earned XP."
  },
  {
    "slug": "steam-profile-preview",
    "name": "Steam Profile Customization Preview",
    "cat": "steam",
    "summary": "Preview a display name, short bio, accent color and initials in a locally rendered profile mockup. It does not change your Steam account.",
    "mode": "preview",
    "formula": "A local visual mockup, not an official Steam layout editor."
  },
  {
    "slug": "steam-account-security-checklist",
    "name": "Steam Account Security Checklist",
    "cat": "steam",
    "summary": "Review practical security steps for your own Steam account without giving this site your password or Steam Guard code.",
    "mode": "checklist",
    "items": [
      "Use a unique strong password",
      "Enable Steam Guard through Steam",
      "Review authorized devices on the official Steam site",
      "Review recent trade offers and account activity",
      "Remove unknown API keys on the official Steam site",
      "Check the destination hostname before signing in",
      "Use official Steam Support if you suspect compromise"
    ],
    "formula": "Completion is a self-reported checklist, not an account security audit.",
    "source": [
      "Steam account security recommendations",
      "https://help.steampowered.com/"
    ]
  },
  {
    "slug": "cs2-report-evidence-organizer",
    "name": "CS2 Report Evidence Organizer",
    "cat": "steam",
    "summary": "Organize your own match notes, map, rounds and observations into a private factual text file. Nothing is sent to Steam.",
    "mode": "evidence",
    "formula": "Your notes are formatted in the browser. The output is not a verdict or a submitted report."
  },
  {
    "slug": "cs2-demo-timeline-viewer",
    "name": "CS2 Demo Command Timeline Viewer",
    "cat": "gameplay",
    "summary": "Inspect the early command/tick timeline from a local Source 2 demo using the existing demo header reader. Does not reconstruct gameplay or parse kills.",
    "mode": "demo",
    "formula": "Reads the existing parser's bounded first 256 KB and lists command offsets and ticks; no upload.",
    "source": [
      "Source 2 demo protocol",
      "https://github.com/SteamDatabase/Protobufs/blob/master/csgo/demo.proto"
    ]
  },
  {
    "slug": "cs2-cooldown-calculator",
    "name": "CS2 Cooldown End-Time Calculator",
    "cat": "gameplay",
    "summary": "Calculate an end time from a cooldown start date/time and the duration shown by your game. Does not predict or remove a penalty.",
    "mode": "date",
    "dateType": "cooldown",
    "formula": "End time = entered start + entered duration."
  },
  {
    "slug": "cs2-community-server-browser",
    "name": "CS2 Community Server Browser",
    "cat": "steam",
    "summary": "Discover current community servers using a reliable server-list data source.",
    "mode": "pending",
    "reason": "Requires a verified live server directory or authorized Steam server-list integration."
  }
];
