import type { Guide } from "../types";
import { S } from "./sources";

export const guide: Guide = {
  slug: "how-to-play-cs2-workshop-maps",
  title: "CS2 Workshop Maps and Practice Commands for CS:GO Players",
  description: "Open a Workshop map in CS2, remove bots, end warmup and restart practice. Learn which old CS:GO console commands need a private server.",
  category: "gameplay",
  summary: "Subscribe to a map on the Counter-Strike 2 Steam Workshop, let Steam download it, then open Play in CS2 and choose the Workshop Maps tab. The map runs on a local server you host, so practice commands work there. If a map does not show up, check the subscription and the download, and refresh the map list.",
  body: `## Practice commands for a private Workshop map

Start the map and wait for its setup to finish. If it uses bots as targets, leave them in place. Otherwise run bot_kick to clear them. Use mp_warmup_end to exit warmup, then mp_restartgame 1 to begin a fresh game after one second. Restarting clears the current score.

These are server commands. Use them on a local practice server you control. A Workshop map can also reset its own rules between drills, so try its built-in controls before pasting an old CS:GO practice config.

## What Workshop maps are good for

The Steam Workshop for Counter-Strike 2 hosts community-made maps: aim maps, prefire and movement courses, utility practice maps and remakes of classic layouts. They are free and run on a server on your own PC, so you can practise without matchmaking, cooldowns or other players.

Valve's own maps are better for learning real lineups, because positions and textures match matchmaking exactly. Workshop maps are best for drills: aim, crosshair placement, movement and reaction.

## Step 1: subscribe to a map

1. Open the Counter-Strike 2 Workshop in Steam or in a browser (it is linked under Sources).
2. Browse or search, for example for "aim" or "prefire".
3. Open a map's page and click **Subscribe**.

Steam downloads subscribed maps automatically. The download appears in Steam's downloads list. Large maps can take a moment.

## Step 2: start the map in CS2

1. Launch CS2 and click **Play**.
2. Choose the **Workshop Maps** tab.
3. Select the map and start it.

If the map you subscribed to is not in the list, use **Refresh map list** in that tab or restart the game. Maps only appear once Steam has finished downloading them.

## Step 3: use practice settings

Because you host the server, practice commands work on Workshop maps. The usual set is \`sv_cheats 1\`, infinite ammo, a long warm-up and grenade trajectories. Our [practice config generator](/cs2-practice-config-generator) writes those commands into a config you can run with one line. Many Workshop maps also have their own settings menus or buttons in the map.

Practice settings stay on your local server. They do not follow you into matchmaking.

## Starting a map from the console

The live build includes the \`host_workshop_map\` command, which takes the map's Workshop file ID (the number at the end of its Workshop page URL), and \`host_workshop_collection\` for a whole collection. These are mainly used when hosting a server, but they also work when the menu route is not convenient. The [console commands reference](/cs2-console-commands) lists them with the rest of the live commands.

## When a map does not work

- **Not in the list:** check that you are still subscribed and that Steam has finished downloading it. Then refresh the list.
- **Fails to load or crashes:** the map may have been made for an older version of CS2 and not updated. Check the comments on its Workshop page, or try another map.
- **Missing textures or errors:** unsubscribe, wait for Steam to remove it, then subscribe again to force a fresh download.
- **Disk errors while downloading:** see our guide to [fixing disk write errors](/guides/fix-cs2-update-stuck-or-disk-write-error).

## Choosing good practice maps

Look for maps with many ratings and recent updates. A short, repeatable drill you do every day is worth more than a long session once a week. Our [practice routine generator](/cs2-practice-routine-generator) builds a warm-up around the time you have, and the map training pages, such as the [map overview](/maps), pair a callout quiz with a warm-up routine for each competitive map.

## Is it safe?

Workshop maps are downloaded through Steam and run in the game like any other map. Be careful with anything outside Steam: maps or "configs" offered as downloads on other sites can contain anything. Stick to the Workshop, read a map's comments before subscribing, and unsubscribe from maps you no longer use so they stop taking up disk space.
`,
  faq: [
    { q: "Where are Workshop maps in CS2?", a: "Open Play and choose the Workshop Maps tab. Maps you have subscribed to appear there once Steam has downloaded them." },
    { q: "Why does my Workshop map not show up in CS2?", a: "It has not finished downloading, the subscription was removed, or the list needs refreshing. Check Steam's downloads, then use Refresh map list." },
    { q: "Can I use sv_cheats on Workshop maps?", a: "Yes. Workshop maps run on a server you host, so practice commands work. They do not carry over to matchmaking." },
  ],
  sources: [S.workshop, S.commands, S.english],
  relatedTools: ["cs2-practice-config-generator", "cs2-practice-routine-generator", "cs2-aim-trainer", "cs2-console-commands"],
  relatedGuides: ["how-to-practice-in-cs2", "how-to-enable-the-cs2-console", "cs2-utility-basics"],
  published: "2026-12-09",
  updated: "2026-12-15",
};
