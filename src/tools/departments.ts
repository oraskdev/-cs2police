/**
 * Tool departments: the eight sections of the tool directory, each with its own landing page at /tools/{slug}.
 * Lightweight labels and colours live in ./types.ts (client-safe); this file holds the long-form landing content.
 * Content is original and states only what the tools and linked pages can back up — no invented statistics.
 */
import { DEPARTMENT_COLOR, DEPARTMENT_LABEL, DEPARTMENT_SLUGS, type DepartmentSlug, type ToolMeta } from "./types";
import { DEPARTMENT_GLYPHS, type Glyph } from "@/components/icons/glyphs";

export type DepartmentLink = { href: string; label: string; note: string };

export type Department = {
  slug: DepartmentSlug;
  name: string;
  /** Accent colour (also exposed as --dept on cards and tiles). */
  color: string;
  icon: Glyph;
  /** One-line card description, ≤ 110 chars. */
  tagline: string;
  /** <title> without the brand suffix, unique, ≤ 60 chars. */
  title: string;
  /** Meta description, 120–160 chars, unique. */
  description: string;
  h1: string;
  /** Answer-first paragraph under the H1. */
  intro: string;
  sections: { heading: string; body: string[] }[];
  faq: { q: string; a: string }[];
  /** Hand-picked links to related site sections (guides, maps, commands …). */
  links: DepartmentLink[];
};

type Content = Omit<Department, "slug" | "name" | "color" | "icon">;

const CONTENT: Record<DepartmentSlug, Content> = {
  "player-steam": {
    tagline: "Check Steam profiles, bans and SteamIDs, keep your account safe and prepare an accurate report.",
    title: "CS2 Player & Steam Tools: Profiles, Bans, SteamIDs",
    description: "Free CS2 player and Steam tools: check profiles and VAC or game bans, convert SteamIDs, check suspicious links, secure your account and prepare a report.",
    h1: "Player & Steam tools for CS2",
    intro: "Everything you need to identify a Counter-Strike 2 account and read its public record. Paste a profile link, custom URL or any SteamID format, and these tools confirm the account through the official Steam Web API, show its public ban history and help you file an accurate report if you need to.",
    sections: [
      { heading: "Start with the account, not the accusation", body: [
        "Most questions about another player begin with a name on the scoreboard, and names change constantly. The reliable identifier is the SteamID64, the 17-digit number that never changes for the life of an account. The SteamID finder and custom URL resolver turn whatever you have, whether that is a profile link, a vanity URL or an old STEAM_0 or [U:1:…] style ID, into that permanent number, and the SteamID converter shows every format side by side so you can match an account across demos, server logs and community sites.",
        "Once you have the account, the Steam profile checker reads what Steam makes public: account visibility, profile level and age where shown, and the ban record. If a profile is private, some fields are simply not available to anyone outside the friends list, and the tools say so rather than guessing.",
      ] },
      { heading: "Reading a ban record correctly", body: [
        "Steam publishes a small set of ban facts for every account: the number of VAC bans, the number of game bans, how many days have passed since the most recent one, and whether the account has a community or trade ban. A VAC ban comes from Valve Anti-Cheat; a game ban is issued by the developer of a specific game. Neither record tells you which game the ban was for, and an old ban on a different title says nothing certain about how someone plays CS2 today. The VAC ban checker and game ban checker present those fields exactly as Steam returns them, and the public ban change tracker lets you watch for changes over time.",
      ] },
      { heading: "Reporting responsibly", body: [
        "If you saw cheating or griefing yourself, report it through the in-game scoreboard or the player's Steam profile, choosing the category that matches what you observed. The report assistant walks through that process, and the evidence organizer turns your own notes on map, rounds and observations into a private, factual text file. Account age, a private profile or a past ban on another game are not evidence on their own, and reporting someone for those reasons alone is not what the report system is for. If you received a competitive cooldown yourself, the cooldown calculator works out when it ends from the duration the game shows you.",
      ] },
      { heading: "Protecting your own account", body: [
        "Most stolen Steam accounts are lost to fake sign-in pages and lookalike links rather than anything technical. The scam link checker inspects a URL for lookalike Steam domains, embedded credentials and other warning signs without opening it, although no check can prove a site is safe. The profile link validator confirms a Steam profile URL or SteamID and shows its canonical form, and the security checklist walks through the protections worth turning on, such as Steam Guard, without ever asking for your login details. Smaller utilities cover account age, the XP needed between Steam levels, a local preview of profile text and colours, and a browser for CS2 community servers from Steam's own server list.",
      ] },
    ],
    faq: [
      { q: "Which SteamID format should I use?", a: "Use the SteamID64 (the 17-digit number starting with 7656119) whenever a tool or site asks for one. It is permanent and unambiguous. The older STEAM_X:Y:Z and [U:1:N] formats describe the same account and can be converted back to the SteamID64 with the SteamID converter." },
      { q: "Can these tools see a private profile?", a: "No. They only read what Steam makes public to everyone. The ban record is public even for private profiles, but fields such as games owned or inventory are not, and the tools mark them as unavailable." },
      { q: "Does a VAC ban on another game mean the player cheats in CS2?", a: "Not necessarily. Steam's public record shows how many VAC and game bans an account has and how long ago the last one was, but not which game they came from. Treat it as context, not proof." },
      { q: "Is reporting through CS2Police the same as reporting in game?", a: "The free report preparation tool helps you identify the account and choose a category, but the report itself is submitted through Steam or the in-game scoreboard. Only Valve decides whether to ban an account." },
    ],
    links: [
      { href: "/report-now", label: "Report a CS2 player", note: "Identify the account and choose the right report category." },
      { href: "/guides/how-to-find-your-steam-id", label: "How to find your Steam ID", note: "Every SteamID format and where each one appears." },
      { href: "/guides/vac-ban-vs-game-ban", label: "VAC ban vs game ban", note: "What each ban means and how long it stays visible." },
      { href: "/guides/how-to-report-a-cheater-in-cs2", label: "How to report a cheater", note: "In-game and Steam profile reporting, step by step." },
      { href: "/guides/steam-account-security-for-cs2-players", label: "Steam account security", note: "Common scams and how Steam Guard protects you." },
    ],
  },

  "aim-academy": {
    tagline: "Reaction, aim, recoil, spray and counter-strafe drills in the browser, plus a daily practice plan.",
    title: "CS2 Aim Academy: Aim, Recoil & Reaction Trainers",
    description: "Free CS2 aim tools: reaction time test, aim trainer, recoil, spray pattern and counter-strafe drills, and a practice routine generator for warm-ups.",
    h1: "Aim Academy: free CS2 aim and reaction tools",
    intro: "Aim Academy collects the tools that measure and train the mechanical side of Counter-Strike 2: how fast you react, and how quickly and cleanly you put the crosshair on a target. They run in your browser with no download, so they work as a warm-up before a match or as a quick check on how you are feeling on a given day.",
    sections: [
      { heading: "What a browser aim tool can and cannot tell you", body: [
        "The reaction time test measures the delay between a colour change on screen and your click. That number includes more than your reflexes: your monitor's refresh rate and response time, your mouse's polling, the browser's frame timing and your operating system all add a little. That is why the most useful comparison is against your own earlier results on the same setup, not against scores from other sites or other people's equipment.",
        "The aim trainer works the same way. It is a clean environment for practising fast, accurate clicks on targets, but it does not reproduce CS2's movement inaccuracy or the way enemies peek. The recoil control and spray pattern trainers add the pull-down motion of a spray, scored per bullet, and the counter-strafe trainer drills the A and D rhythm of stopping before you shoot. Their patterns and timings are training aids rather than copies of the game's exact recoil, and none of them sends input to CS2, so treat them as warm-ups and do the final, game-specific work inside CS2 itself.",
      ] },
      { heading: "Turning drills into better aim in matches", body: [
        "Most aim problems in Counter-Strike are not about raw flick speed. Crosshair placement, keeping the crosshair at head height where an enemy is likely to appear, means less distance to cover when they do. Counter-strafing, stopping your movement before you shoot, matters because CS2 rifles and pistols are far less accurate while moving. Short bursts at range and controlled sprays up close round out the basics. A good routine pairs a few minutes of browser drills with practice-mode work on those habits, and the practice routine generator builds a structured session from the time you have and the area you want to focus on.",
        "Consistency of setup is the other half. If you change sensitivity often, muscle memory never settles. Pick a sensitivity with the converter or eDPI calculator in Config Studio, keep it for weeks rather than days, and follow your aim trainer results in the accuracy tracker in Performance Lab so you can see whether a change actually helped.",
      ] },
    ],
    faq: [
      { q: "What is a good reaction time for CS2?", a: "There is no single correct figure, because browser tests include your monitor, mouse and system latency as well as your own reaction. Track your average over several attempts on the same setup and watch for changes, rather than comparing with numbers measured on other equipment." },
      { q: "Does an aim trainer actually help in CS2?", a: "It can help mouse control and target acquisition, especially as a warm-up. The recoil, spray and counter-strafe trainers practise the motions involved, but crosshair placement and the game's exact recoil still have to be practised in CS2 itself." },
      { q: "Should I use my CS2 sensitivity in the aim trainer?", a: "Yes, if possible. Matching the distance your mouse travels for the same turn keeps the practice relevant. Use the sensitivity converter or cm/360 calculator to work out the equivalent." },
      { q: "How long should a warm-up be?", a: "Long enough to feel settled, not so long you are tired before the match. Many players use ten to twenty minutes split between a browser drill and a few minutes in practice mode or deathmatch." },
    ],
    links: [
      { href: "/guides/how-to-practice-in-cs2", label: "How to practice in CS2", note: "Practice mode, useful commands and a structured routine." },
      { href: "/guides/how-to-choose-your-cs2-sensitivity", label: "Choosing your sensitivity", note: "eDPI, cm/360 and zoom sensitivity explained." },
      { href: "/tools/config-studio", label: "Config Studio", note: "Sensitivity, crosshair and keybind tools." },
      { href: "/tools/performance-lab", label: "Performance Lab", note: "Track accuracy and review your own demos." },
      { href: "/training", label: "Training Academy", note: "Daily aim and utility challenges with streaks." },
    ],
  },

  "skin-intelligence": {
    tagline: "Inventory value, float and wear, trade-ups, market fees, stickers and Doppler phases.",
    title: "CS2 Skin Tools: Inventory Value, Float, Trade-Ups & Fees",
    description: "Free CS2 skin tools: value a public inventory, calculate float and wear, trade-up costs and Steam Market fees, and search stickers and Doppler phases.",
    h1: "Skin Intelligence: CS2 inventory and skin tools",
    intro: "Skin Intelligence covers the cosmetic economy of Counter-Strike 2: what is in a public inventory, roughly what it is worth on the open market, and how an item's float value maps to its wear condition. Prices come from a named marketplace source with the time they were fetched, and nothing is invented when data is missing.",
    sections: [
      { heading: "How inventory values are estimated", body: [
        "The inventory value checker and inventory lookup read a public CS2 inventory through Steam, then match each item to current listing prices from a single, named marketplace. Those are asking prices before fees, not what you would receive in a sale, and they move constantly. Items that are not marketable or not currently listed are labelled as unpriced instead of being given a made-up figure. Storage unit contents are not part of what Steam returns for an inventory, so no outside tool can include them.",
        "If an inventory is private, Steam does not return it at all. Making an inventory public is a choice the account owner makes in their Steam privacy settings.",
      ] },
      { heading: "Float value and wear, in plain terms", body: [
        "Every skin has a float value between 0 and 1 that decides its wear condition. Factory New covers 0.00 to 0.07, Minimal Wear 0.07 to 0.15, Field-Tested 0.15 to 0.38, Well-Worn 0.38 to 0.45 and Battle-Scarred 0.45 to 1.00. Many skins can only drop within a narrower range, which is why some finishes never exist in every condition. The float calculator shows where a value falls and how a skin's own range affects the result.",
        "Two items with the same wear name can look different, and two items with different names can look almost identical near a boundary. When the exact appearance matters, check the item's inspect view rather than relying on the label alone. The wear eligibility checker shows which exteriors a skin can exist in from its float range, the Doppler phase checker turns a paint index into its phase, and the sticker catalog searches every sticker in the game's item schema by player, team, event or finish.",
      ] },
      { heading: "Buying, selling and trade-ups with your own numbers", body: [
        "Several tools work only from figures you enter, so they never pretend to know a market they cannot see. The Steam Market fee calculator splits a price into what the seller receives and the fees on top, the trade-up calculator works out the cost of the inputs and the sale price you would need to break even (it does not predict the outcome or the odds), and the price comparison sets your own marketplace quotes side by side with their fees. The portfolio profit calculator, personal price history and loadout budget builder keep track of what you paid, what you observed and what you plan to spend.",
      ] },
      { heading: "Staying safe with skins", body: [
        "Most skin losses come from scams rather than bad prices: fake trade or gambling sites that copy Steam's sign-in page, people asking for your Steam Web API key, and impersonators of friends or support staff. Trade only through Steam's own trade offers, check every item in an offer before you confirm, and never share login codes. The Steam account security guide covers the common tricks in detail.",
      ] },
    ],
    faq: [
      { q: "Are the inventory values what I would get if I sold?", a: "No. They are current listing prices on one marketplace, before fees, and they change throughout the day. Treat them as an estimate of market interest, not a guaranteed sale price." },
      { q: "Why is my inventory not showing up?", a: "Steam only returns inventories that are set to public. Check your Steam privacy settings, and allow a little time after changing them because results are cached briefly." },
      { q: "What float is Factory New?", a: "Factory New covers float values from 0.00 up to 0.07. Minimal Wear runs from 0.07 to 0.15, Field-Tested from 0.15 to 0.38, Well-Worn from 0.38 to 0.45 and Battle-Scarred from 0.45 to 1.00." },
      { q: "Does the price comparison scrape other marketplaces?", a: "No. You enter the offers you have seen yourself and it compares them including fees, with an optional cached Skinport reference price. We do not scrape services that do not allow it." },
    ],
    links: [
      { href: "/skins", label: "CS2 skin reference", note: "Rarity, collection, float range, prices per wear and daily price history." },
      { href: "/stickers", label: "CS2 sticker reference", note: "Tournament, capsule and current price for every sticker." },
      { href: "/guides/steam-account-security-for-cs2-players", label: "Steam account security", note: "Scams, API key theft and how to protect your items." },
      { href: "/steam-profile-checker", label: "Steam profile checker", note: "Confirm who you are trading with before you accept." },
      { href: "/guides/vac-ban-vs-game-ban", label: "VAC ban vs game ban", note: "Which bans affect trading and the market." },
      { href: "/news", label: "CS2 news and patch notes", note: "Case, collection and market changes as they ship." },
    ],
  },

  "performance-lab": {
    tagline: "Match stats and ratings, demo review, weapon data and economy planning for steady improvement.",
    title: "CS2 Performance Lab: Stats, Ratings, Demos & Economy",
    description: "Free CS2 improvement tools: K/D, ADR, KAST and rating calculators, demo review, weapon damage and penetration data, and economy and round timer tools.",
    h1: "Performance Lab: tools to review and improve your CS2 play",
    intro: "Performance Lab is for the work that happens around matches: reviewing what went wrong, measuring your own stats and ratings, keeping notes that turn into habits, and making better decisions about money, weapons and time inside a round. None of these tools play the game for you; they make it faster to find the moments worth studying and easier to remember what you learned.",
    sections: [
      { heading: "A review loop that fits into twenty minutes", body: [
        "Watching a full demo back at normal speed takes as long as the match and rarely leaves you with anything specific. A tighter loop works better: open the demo header reader to confirm the map, server and game build, jump to the rounds you lost or felt unsure about, and use demo bookmarks to note the tick or round where each mistake happened; each bookmark gives you a demo_gototick command to jump straight back. Rate yourself and write one or two lessons per match in the gameplay review journal, and look back over the journal every week to see which mistakes keep repeating.",
        "The accuracy tracker adds a simple, honest measure: it turns your aim trainer sessions into accuracy and time-to-hit charts with a moving average, so you can watch the trend instead of judging by feel. It is most useful when you change one thing at a time, such as a sensitivity tweak or a new warm-up, so you can see whether that change made a difference.",
      ] },
      { heading: "Money and time are part of performance", body: [
        "Many rounds are decided before anyone fires a shot. The economy calculator works out what your team can afford next round given wins, losses and the loss bonus, and the buy round planner lets you build each player's loadout from the current price list and see what everyone would have next round if this one is lost, so a full buy, force or save is decided with real numbers. The round timers show the fixed clocks that shape late-round decisions: the bomb detonates 40 seconds after it is planted, and a defuse takes 10 seconds, or 5 with a defuse kit, so you can tell at a glance whether a retake or a defuse attempt is still possible.",
        "The CS2 economy guide explains the rules behind those numbers, and the demo guide shows how to watch and download your own matches in the first place. For weapon choices, the weapon comparison sets two buy-menu items side by side, the damage calculator works out hits needed from a damage value you observed, and the wall penetration reference lists each gun's penetration power, armour penetration and range falloff from the game's own weapon data.",
      ] },
      { heading: "Numbers that describe your own play", body: [
        "The stat calculators turn totals you already have into the figures players compare: K/D, ADR, KAST, headshot percentage and win rate, plus a private match log that adds them up over time. The Premier rating and FACEIT Elo calculators project a rating from the gains and losses you enter, and the rank comparison puts two values side by side without inventing a conversion between them. The HLTV rating estimator calculates the published Rating 1.0 formula and a 2.0-style approximation; both are unofficial, because HLTV's current rating is proprietary. Treat any single match as noise and look at trends over many.",
      ] },
    ],
    faq: [
      { q: "Do I need to upload my demo anywhere?", a: "No. The demo header reader reads the file locally in your browser and never uploads it, and bookmarks and journal entries are stored only in your browser. You can export bookmarks as JSON or plain text if you want a copy." },
      { q: "How many demos should I review each week?", a: "Quality beats quantity. Reviewing one or two matches properly, with notes you act on, tends to help more than skimming many." },
      { q: "Is the HLTV rating estimator the real HLTV rating?", a: "No. It uses the Rating 1.0 formula HLTV published and a community approximation of 2.0. HLTV's current rating is proprietary, so treat the result as an estimate for comparing your own matches." },
      { q: "Is the economy calculator exact?", a: "It follows CS2's standard competitive economy rules. Custom servers and community modes can change those values, and the calculator cannot know what your teammates will actually spend." },
      { q: "How long is the bomb timer in CS2?", a: "In standard competitive play the bomb detonates 40 seconds after it is planted. A defuse takes 10 seconds without a kit and 5 seconds with one." },
    ],
    links: [
      { href: "/guides/how-to-review-your-own-cs2-demos", label: "How to review your own demos", note: "A focused 20-minute review method." },
      { href: "/guides/how-to-watch-and-download-cs2-demos", label: "Watch and download CS2 demos", note: "Where demos are saved and the playback controls." },
      { href: "/guides/cs2-economy-guide", label: "CS2 economy guide", note: "Loss bonus, kill rewards and buy rounds explained." },
      { href: "/tools/aim-academy", label: "Aim Academy", note: "Warm-up drills and reaction time testing." },
    ],
  },

  "config-studio": {
    tagline: "Sensitivity, crosshair, keybinds, viewmodel and autoexec tools that output ready-to-paste commands.",
    title: "CS2 Config Studio: Sensitivity, Crosshair & Config Tools",
    description: "Free CS2 config tools: convert sensitivity from other games, calculate eDPI and cm/360, build crosshairs, binds, viewmodel, launch options and a full autoexec.",
    h1: "Config Studio: build and tune your CS2 config",
    intro: "Config Studio is where you set up Counter-Strike 2 the way you want it and keep it that way. Convert your sensitivity from another game, design a crosshair, generate binds and a viewmodel, then collect everything into an autoexec you can carry between PCs. Every tool shows the exact console commands it produces, so you always know what is being changed.",
    sections: [
      { heading: "Sensitivity: one number, measured properly", body: [
        "Sensitivity only means something together with your mouse DPI. The eDPI calculator multiplies the two into a single figure you can compare between players, and the cm/360 calculator turns it into the physical distance your mouse travels for a full turn, which is the most portable way to describe how a setup feels. CS2 shares its yaw value with other Source-engine games, and the game-specific converters translate from titles that use different scales so your muscle memory carries over. The zoom sensitivity calculator handles scoped weapons separately, because the zoomed field of view changes how far each mouse movement turns you.",
      ] },
      { heading: "Crosshair, viewmodel and binds", body: [
        "A crosshair should be easy to see on every map without hiding small targets. The crosshair generator previews size, gap, thickness, outline and colour and produces both console commands and a share code; the decoder does the reverse, turning a share code into readable settings. The viewmodel generator sets the field of view and offsets for how your weapon sits on screen, and the keybind and buy bind generators produce bind commands with the correct syntax so a single key can buy a full loadout or toggle a setting.",
      ] },
      { heading: "Keeping it all in one file", body: [
        "An autoexec is a plain text config file that runs your commands every time the game starts, which protects your settings from resets and makes moving to a new PC painless. The autoexec generator assembles one from the settings you choose, the launch options builder covers options that still have an effect in CS2, and the config diff compares two configs line by line so you can see exactly what changed. When you need a single command, the console command search finds it by name or by what it does.",
        "Change one thing at a time and play with it for a while before judging it. Constant tweaking makes it impossible to tell whether a setting helped.",
      ] },
    ],
    faq: [
      { q: "What is a good eDPI for CS2?", a: "There is no single right value. Many experienced players settle on a fairly low sensitivity because it makes small corrections easier, but what matters is that it is comfortable and consistent for you. Use the eDPI and cm/360 calculators to compare options objectively." },
      { q: "Where does the autoexec file go?", a: "In the cfg folder inside the CS2 installation's game\\csgo directory. Adding +exec autoexec to your launch options makes sure it runs at start-up. The autoexec guide has the full steps." },
      { q: "Will these configs get me banned?", a: "No. The tools only produce standard console commands and settings that the game itself accepts. They do not modify game files or run anything alongside CS2." },
      { q: "Can I convert sensitivity from Valorant, Fortnite, PUBG, Overwatch or Apex?", a: "Yes. Each converter uses the yaw value of the source game to keep the same distance per turn. Field of view differences mean it will feel slightly different at the edges of the screen even when the 360 distance matches." },
    ],
    links: [
      { href: "/commands", label: "CS2 console commands", note: "Every verified command with defaults and examples." },
      { href: "/configs", label: "Community config library", note: "Reviewed configs shared by players, with previews." },
      { href: "/guides/how-to-create-a-cs2-autoexec", label: "How to create an autoexec", note: "Location, setup and what to put in it." },
      { href: "/guides/cs2-crosshair-settings-guide", label: "Crosshair settings guide", note: "Styles, commands and share codes explained." },
      { href: "/guides/how-to-choose-your-cs2-sensitivity", label: "Choosing your sensitivity", note: "eDPI, cm/360 and zoom sensitivity." },
      { href: "/pro-settings", label: "Pro settings", note: "Verified professional settings, as they are checked." },
    ],
  },

  "map-academy": {
    tagline: "Learn callouts, find and drill real smoke and flash lineups, and set up a practice server.",
    title: "CS2 Map Academy: Callouts, Lineups & Practice Tools",
    description: "Free CS2 map tools: search callouts, quiz yourself on every map, find and learn smoke, flash, molotov and HE lineups and generate a practice config.",
    h1: "Map Academy: CS2 callouts and map practice tools",
    intro: "Map Academy helps you learn Counter-Strike 2 maps the way teams talk about them. Look up any callout you hear, drill the names until they are automatic, and build a practice config for working on smokes, flashes and molotovs in an empty server. Each tool links back to our map guides, which have an original labelled schematic for every map.",
    sections: [
      { heading: "Callouts first", body: [
        "A callout is a short, shared name for a place, so that one word tells four teammates exactly where an enemy is. New players often know roughly where something happened but not what to call it, which costs time in the moment that matters. The callout finder searches every map we cover at once, so a name you heard in voice chat leads straight to the map and area it belongs to. The callout trainer then highlights one zone at a time on a schematic and asks you to pick the right name, which builds the quick recall you need mid-round far faster than reading a list.",
        "Start with the map you play most, learn the main routes from each spawn, then fill in the smaller positions. Names vary a little between communities, so the map pages list common alternatives where they exist.",
      ] },
      { heading: "Utility practice without the busywork", body: [
        "Learning a smoke or flash lineup means throwing it again and again from the same spot. The practice config generator writes a practice.cfg with the commands that make that quick: long rounds with no freeze time, maximum money, buy anywhere, infinite ammo, grenade trajectory preview, bullet impacts and bot control. These are server-side practice settings that only work on a private or offline server you control. Load it, practise, and the utility basics guide explains what each type of grenade is for and when to use it.",
        "To decide what to practise, the grenade lineup finder filters smoke, flashbang, molotov and HE lineups by map, type and jump throw, and shows where to stand, where to aim and where each one lands. The smoke and flashbang lineup trainers let you study those lineups one by one and then quiz yourself. The lineups come from an openly licensed community project and were recorded in the game by its contributors.",
      ] },
    ],
    faq: [
      { q: "Which maps are covered?", a: "Every map in the current Active Duty pool plus popular reserve maps. The maps section lists them all, each with its own schematic, callout table and quiz." },
      { q: "Are callouts the same in every team?", a: "The core names are widely shared, but some positions have more than one common name. Our map pages list the usual alternatives; agree on names with your own team when they differ." },
      { q: "Can I use the practice config on official servers?", a: "No. Most practice commands require sv_cheats 1, which only works on a local or private server you control. They have no effect in matchmaking." },
      { q: "What is the fastest way to learn callouts?", a: "Learn the main routes for one map, then use the callout trainer for a few minutes before you play. Saying the names out loud in matches fixes them quickly." },
    ],
    links: [
      { href: "/maps", label: "CS2 map callouts and guides", note: "Labelled schematics and callout tables for every map." },
      { href: "/guides/cs2-map-callouts-how-to-learn-them", label: "How to learn callouts fast", note: "A practical method for new maps." },
      { href: "/guides/cs2-utility-basics", label: "CS2 utility basics", note: "Smokes, flashes, molotovs and HE grenades." },
      { href: "/guides/how-to-practice-in-cs2", label: "How to practice in CS2", note: "Practice mode, commands and routines." },
    ],
  },

  "hardware-lab": {
    tagline: "FPS, frame time, resolution, input and display tests, network checks and fixes for CS2 errors.",
    title: "CS2 Hardware Lab: FPS, Input Tests, Network & Fixes",
    description: "Free CS2 hardware tools: FPS and frame time calculators, mouse, keyboard and refresh rate tests, network checks, audio settings and an error finder.",
    h1: "Hardware Lab: CS2 performance and hardware tools",
    intro: "Hardware Lab covers the link between your PC and the game: how many frames you get and how evenly they arrive, which resolution and aspect ratio you play on, what your mouse and headphones are doing, and what to try when CS2 throws an error. The tools explain each setting's real trade-off instead of promising a magic boost.",
    sections: [
      { heading: "Frames per second versus frame time", body: [
        "FPS counts how many frames you get each second; frame time is how long each one takes, in milliseconds. They are two views of the same thing: 1000 divided by your frame rate gives the average frame time, so 240 FPS means about 4.2 ms per frame and 144 FPS about 6.9 ms. What players feel as stutter is usually a few frames that take much longer than the rest, which an average FPS figure hides. The frame time calculator converts between the two and relates them to your monitor's refresh rate, and the FPS optimisation advisor and hardware settings advisor suggest which video settings to change first for your type of system.",
      ] },
      { heading: "Resolution, aspect ratio and your mouse", body: [
        "Some players use a 4:3 resolution stretched to fill a 16:9 screen, which makes models look wider at the cost of a narrower field of view; others prefer native resolution for clarity. The resolution and stretched resolution calculators show the pixel and field-of-view effects of each choice so you can decide with the numbers in front of you. If you change mouse, the DPI converter keeps your sensitivity identical when the new mouse uses a different DPI.",
      ] },
      { heading: "Sound and errors", body: [
        "Good audio is information: footsteps, reloads and utility all tell you where enemies are. The audio settings builder explains CS2's audio options and generates the matching commands. When something breaks, the error finder matches the message you see, such as session verification or server connection problems, to an ordered list of safe fixes, starting with the least disruptive. Most issues are solved long before a reinstall is needed.",
      ] },
      { heading: "Input, display and connection checks", body: [
        "A set of browser tests checks the hardware around the game: the refresh rate your browser actually animates at, the rate your mouse delivers movement events, clicks per second, and which keyboard keys arrive and how quickly. They measure what the browser sees, which is close to but not the same as what CS2 sees. The latency and connection reliability tests measure requests to this website rather than to a Valve server, so they are best for spotting an unstable connection, and the network troubleshooting wizard walks through the checks in order. For frame rate, the FPS cap calculator relates a cap to your refresh rate, and the CPU vs GPU frame-time estimator and FPS scenario calculator work from numbers you measured yourself.",
      ] },
    ],
    faq: [
      { q: "How much FPS do I need for CS2?", a: "Enough to stay at or above your monitor's refresh rate with stable frame times. Even frame delivery matters more than a high average, so watch the frame time graph as well as the FPS number." },
      { q: "Is stretched resolution better?", a: "It is a preference. Stretched 4:3 makes models appear wider but shows less of the screen horizontally. The resolution calculators show exactly what changes so you can choose." },
      { q: "Do launch options increase FPS?", a: "Most old launch options from CS:GO no longer do anything in CS2. The launch options builder in Config Studio and our launch options guide list the ones that still have an effect." },
      { q: "What should I try first when CS2 will not start?", a: "Restart Steam and verify the game files before anything more drastic. The error finder gives the full ordered list for each common message." },
    ],
    links: [
      { href: "/guides/best-cs2-settings-for-fps", label: "Best CS2 settings for FPS", note: "What each video option really costs." },
      { href: "/guides/fix-cs2-stuttering-and-fps-drops", label: "Fix stuttering and FPS drops", note: "Safe fixes in the right order." },
      { href: "/guides/cs2-audio-settings-guide", label: "CS2 audio settings guide", note: "EQ, isolation, voice and music." },
      { href: "/guides/nvidia-reflex-and-amd-anti-lag-in-cs2", label: "Reflex and Anti-Lag in CS2", note: "What to enable for lower latency." },
      { href: "/guides/how-to-show-fps-and-network-stats-in-cs2", label: "Show FPS and network stats", note: "Turn on CS2's telemetry overlay." },
    ],
  },

  "pro-zone": {
    tagline: "Patch notes, server status, player counts and the pro tournament calendar for CS2.",
    title: "CS2 Pro Zone: Patches, Servers, Players & Tournaments",
    description: "Free CS2 tools for following the game: a patch tracker, live server status, the current player count, a pro tournament calendar, plus pro settings.",
    h1: "Pro Zone: follow the state of competitive CS2",
    intro: "Pro Zone gathers the tools for keeping up with Counter-Strike 2 as a competitive game: what changed in the latest update, whether Valve's servers are healthy right now, and how many people are playing. Every figure comes from an official or named source with the time it was fetched, and anything we cannot source properly is clearly marked as unavailable.",
    sections: [
      { heading: "Know what changed before you queue", body: [
        "CS2 updates can move a wall, change a weapon's price or adjust how a mechanic works, and the first you hear of it is often a round that plays out differently from what you expected. The patch tracker lists Valve's official CS2 release notes and announcements in date order, each linked to the original post, so you can read exactly what changed in Valve's own words. Our news section covers the larger updates in more depth.",
      ] },
      { heading: "Is it the servers or is it me?", body: [
        "When matchmaking will not connect or games feel unplayable, the first question is whether the problem is on your side. The server status page shows what Valve's game coordinator reports for matchmaking, Steam logon, community and inventory services and the load on each datacenter, and the player count shows how many people are in the game right now, read from the Steam Web API. If both look normal, the network troubleshooting guides are the next stop.",
      ] },
      { heading: "Pro settings and tournaments, done honestly", body: [
        "Professional players' settings are popular reference points, but published lists are often out of date or copied from each other. Our pro settings library only lists settings we can verify against a primary source, with the date checked, and it is being built up carefully. The tournament calendar lists professional CS2 events that are running, coming up in the next six months or finished recently, with dates in your own time zone. Its data comes from a licensed esports data provider and is refreshed by background jobs; fields the provider does not supply are left out rather than guessed.",
      ] },
    ],
    faq: [
      { q: "Where does the player count come from?", a: "From the Steam Web API's current player figure for CS2, refreshed regularly and shown with the time it was fetched. If Steam does not return a number, we show it as unavailable." },
      { q: "How quickly does the patch tracker update?", a: "It checks Valve's official news feed for CS2 every hour, so a new post normally appears within the hour after Valve publishes it." },
      { q: "Where does the tournament calendar get its data?", a: "From a licensed esports data provider, stored by background jobs that refresh matches every 30 minutes and tournaments every few hours. Times are shown in your own time zone." },
      { q: "Should I copy a professional player's settings?", a: "They can be a reasonable starting point, especially for crosshair and viewmodel, but sensitivity and video settings depend on your own hardware and comfort. Use Config Studio to adapt them." },
    ],
    links: [
      { href: "/esports", label: "CS2 esports", note: "Live, upcoming and recent professional matches." },
      { href: "/pro-settings", label: "Pro settings", note: "Professional settings verified against primary sources." },
      { href: "/news", label: "CS2 news and patch notes", note: "Coverage of updates and changes." },
      { href: "/guides/cs2-premier-mode-and-cs-rating-explained", label: "Premier and CS Rating explained", note: "How the competitive ladder works." },
      { href: "/guides/fix-cs2-failed-to-reach-any-official-servers", label: "Fix server connection errors", note: "When CS2 cannot reach official servers." },
      { href: "/tools/config-studio", label: "Config Studio", note: "Adapt pro settings to your own setup." },
    ],
  },
};

export const DEPARTMENTS: Department[] = DEPARTMENT_SLUGS.map((slug) => ({
  slug,
  name: DEPARTMENT_LABEL[slug],
  color: DEPARTMENT_COLOR[slug],
  icon: DEPARTMENT_GLYPHS[slug],
  ...CONTENT[slug],
}));

const bySlug = new Map(DEPARTMENTS.map((d) => [d.slug, d]));

export function getDepartment(slug: string): Department | undefined {
  return bySlug.get(slug as DepartmentSlug);
}

export function departmentPath(slug: DepartmentSlug): string {
  return `/tools/${slug}`;
}

/** Tools of one department, in the given order. */
export function toolsInDepartment<T extends Pick<ToolMeta, "department">>(tools: T[], slug: DepartmentSlug): T[] {
  return tools.filter((t) => t.department === slug);
}
