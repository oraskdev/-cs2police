import type { ToolMeta } from "../types";
import { COMMANDS, SRC, VERIFIED_BUILD } from "@/content/commands";

const U = "2026-12-06";
const N = COMMANDS.length;

export const dataTools: ToolMeta[] = [
  {
    slug: "cs2-console-commands",
    name: "CS2 Console Command Search",
    title: "CS2 Command Search: Find Any Console Command Fast",
    description: `Find a CS2 command in seconds. Search ${N} verified console commands by name or by what they do, see the default value and copy the command with one click.`,
    h1: "Find a CS2 console command",
    category: "config",
    department: "config-studio",
    blurb: "Search verified CS2 commands by name or purpose and copy them.",
    keywords: ["cs2 command search", "find cs2 command", "cs2 command finder", "cs2 cvar search", "cs2 console command lookup"],
    summary: `Type part of a command name, or simply what you want to change, and the search returns matching CS2 console commands with a one-line explanation, the default value and a copy button. The index covers ${N} commands and settings checked against the live game build, so results are never leftover CS:GO commands that no longer work.`,
    howTo: [
      "Type a command name or a plain description into the search box, for example crosshair gap, radar zoom, fps or noclip.",
      "Optionally narrow the results with the category menu, such as Crosshair, Binds & config or Practice.",
      "Read the one-line summary and the default value to confirm it is the command you want. A yellow sv_cheats 1 badge marks practice-only commands.",
      "Select Copy to put the command name on your clipboard, then paste it into the CS2 console and add a value.",
      "Select the command name to open its full page with accepted values, examples, related commands and sources.",
    ],
    sections: [
      { heading: "How the search works", body: [
        "The search runs entirely in your browser over a small built-in index, so results update as you type and nothing you enter is sent anywhere. Each entry in the index holds the command name, its category, whether it is a stored setting or an action, its default value where the game defines one, and a one-sentence summary.",
        "Your query is split into words, and every word has to appear in either the command name or the summary. Underscores, hyphens and plus signs are treated as spaces, which means you do not need to remember exact spelling: crosshair gap finds cl_crosshair_gap, and jump finds the +jump action as well as the server settings that govern jumping. Results are ranked so that exact and prefix matches on the name come first, then commands whose name contains your words, then commands that only mention them in the description.",
        "Because descriptions are searched too, you can look for an outcome instead of a name. Searching for left hand returns the commands that control which hand holds your weapon, and searching for packet loss returns the buffering setting that smooths it over, even though neither phrase appears in a command name.",
      ] },
      { heading: "Where the data comes from", body: [
        `Every command in the index was checked against a dump of the live game, build ${VERIFIED_BUILD.patch} dated ${VERIFIED_BUILD.date}, published by the SteamDatabase GameTracking project. Default values, value ranges and the cheat flag are taken from that dump. Explanations of behaviour are our own and are cross-checked against Valve's official release notes wherever a change was announced there.`,
        "This matters because Counter-Strike 2 dropped or renamed a large number of CS:GO commands, and many command lists online still include them. If a command is not in this index, that does not prove it is gone, since the index is a curated subset and not the full list of several thousand variables. It does mean we have not verified it, and we would sooner leave a command out than describe it wrongly.",
      ] },
      { heading: "Search tool or full list?", body: [
        "This page is built for quick look-ups: you know roughly what you need and want the exact name to paste into the console. If you would rather read through everything, the CS2 console commands list at /commands shows the same commands grouped by category, together with a guide to enabling the console and a summary of what changed from CS:GO.",
        "Commands marked sv_cheats 1 are practice tools. They only work on a local game or a private server where you have enabled cheats, and they do nothing in matchmaking. Server settings, which mostly begin with mp_, sv_ or bot_, similarly only take effect where you are the host or an administrator.",
      ] },
    ],
    examples: [
      { title: "Finding a command by what it does", body: "Typing radar zoom returns cl_radar_scale first, with its summary explaining that it sets how zoomed in the radar map is and that the default is 0.7. Copy it, paste it into the console and add your value, for example cl_radar_scale 0.4." },
      { title: "Checking an old CS:GO command", body: "Typing netgraph returns cl_hud_telemetry_serverrecvmargin_graph_show, whose summary states that it is the official replacement for cq_netgraph. There is no net_graph entry, because that CS:GO overlay does not exist in CS2; the telemetry settings listed under Network & performance show frame time and ping instead." },
      { title: "Filtering to practice commands", body: "Choosing the Practice & server (sv_cheats) category with an empty search box lists the practice helpers in one place, including noclip, the grenade trajectory preview settings and warmup controls, each marked if it needs sv_cheats 1." },
    ],
    faq: [
      { q: "How do I open the console in CS2 to use these commands?", a: "Open Settings, go to the Game tab and set Enable Developer Console (~) to Yes. Then press the grave/tilde key below Esc. If that key does not respond on your keyboard layout, bind Toggle Console to another key in the Keyboard / Mouse settings." },
      { q: "Why can't I find a command I used in CS:GO?", a: "Either it no longer exists in CS2 or it is not part of our verified subset. Commands such as net_graph, cl_righthand, cl_updaterate and cl_cmdrate were removed, and the crosshair size commands were renamed in the September 2026 crosshair update. Try searching for what the command did instead of its old name." },
      { q: "Does the search include every CS2 command?", a: `No. The game has several thousand commands and variables, most of them internal or developer-only. The index contains ${N} that players actually use, each verified individually. The source dumps linked on this page contain the complete raw list.` },
      { q: "Are these commands allowed in matchmaking?", a: "Client settings such as crosshair, viewmodel, radar and audio commands are ordinary game settings and are fine anywhere. Commands marked sv_cheats 1 cannot be enabled on official servers at all, so they cannot affect a match. Nothing in the index is a cheat for servers you do not control." },
      { q: "How current is the data?", a: `It was last checked on ${U} against build ${VERIFIED_BUILD.patch}. Valve can change defaults or remove commands in any update, so each command page shows the date it was verified.` },
    ],
    sources: [
      { label: "CS2 convar dump of the live build (SteamDatabase GameTracking-CS2)", url: SRC.convars },
      { label: "CS2 command dump of the live build (SteamDatabase GameTracking-CS2)", url: SRC.commands },
      { label: "Official Counter-Strike 2 release notes (Valve)", url: "https://www.counter-strike.net/news/updates" },
    ],
    dataDeps: ["None — runs entirely in your browser", `Built-in index of ${N} commands verified against CS2 build ${VERIFIED_BUILD.patch}`],
    updated: U,
    related: ["cs2-sensitivity-converter", "cs2-zoom-sensitivity-calculator", "cs2-resolution-calculator", "cs2-frame-time-calculator", "edpi-calculator"],
    status: "live",
    tests: ["tests/unit/commands/search.test.ts", "tests/unit/commands/dataset.test.ts", "tests/unit/commands/search-index.test.ts"],
  },
];
