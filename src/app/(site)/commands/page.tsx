import Link from "next/link";
import { CATEGORY_COUNTS, COMMANDS, COMMANDS_UPDATED, SRC, VERIFIED_BUILD, toSearchItem } from "@/content/commands";
import { pageMeta, breadcrumbLd, abs } from "@/lib/seo";
import { getTool } from "@/tools/registry";
import { Crumbs, Notice } from "@/components/ui";
import { JsonLd } from "@/components/JsonLd";
import { CommandSearchUI } from "@/tools/data/CommandSearch";

const TITLE = `CS2 Console Commands List – Crosshair, FPS & Practice`;
const DESCRIPTION = `Search ${COMMANDS.length} verified CS2 commands by name or category. Copy crosshair, FPS, radar and practice commands, check their defaults and see which require sv_cheats.`;

export const metadata = pageMeta({ title: TITLE, description: DESCRIPTION, path: "/commands" });

export default function CommandsIndexPage() {
  const items = COMMANDS.map(toSearchItem);
  const categories = CATEGORY_COUNTS.map((c) => ({ id: c.id, label: c.label }));
  const cheatCount = COMMANDS.filter((c) => c.requiresCheats).length;
  const searchTool = getTool("cs2-console-commands");

  return (
    <div className="container-x pb-8 pt-6 md:pt-10">
      <Crumbs items={[{ name: "Home", href: "/" }, { name: "Commands" }]} />

      <header className="mt-5 max-w-3xl">
        <p className="eyebrow">Command reference</p>
        <h1 className="mt-2 text-3xl font-bold leading-tight md:text-[2.6rem]">CS2 console commands</h1>
        <p className="mt-4 text-lg leading-relaxed text-[#cdd8ea]">
          To use console commands in Counter-Strike 2, open Settings, go to the Game tab and set <strong className="text-silver">Enable Developer Console (~)</strong> to Yes. Then press the{" "}
          <kbd className="mono rounded border border-line-2 bg-ink-2 px-1.5 py-0.5 text-[.9em] text-silver">`</kbd> key (grave/tilde, below Esc) to open the console, type a command and press Enter.
        </p>
        <p className="mt-3 text-mute">
          This reference lists {COMMANDS.length} commands and settings that exist in the live game. Each one was checked against a dump of build {VERIFIED_BUILD.patch} ({VERIFIED_BUILD.date}), so the defaults and value ranges are the current ones, not leftovers from CS:GO. {cheatCount} of them are cheat-protected practice commands and are labelled as such.
        </p>
      </header>

      <nav aria-label="Command categories" className="mt-6">
        <ul className="flex flex-wrap gap-2">
          {CATEGORY_COUNTS.map((c) => (
            <li key={c.id}>
              <a href={`#${c.id}`} className="btn btn-ghost btn-sm">
                {c.label} <span className="mono text-dim">{c.count}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-label="Search the command list" className="mt-8">
        <CommandSearchUI items={items} categories={categories} grouped />
      </section>

      <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article className="prose-cs min-w-0">
          <h2 className="!mt-0">How to open the console if the key does not work</h2>
          <p>
            The console key is bound to <code>toggleconsole</code>. On keyboard layouts where the key below Esc produces a different character, the default binding may not respond. Open Settings, choose Keyboard / Mouse, find Toggle Console and assign a key you can reach, such as F10. As a fallback, add <code>-console</code> to the game&apos;s launch options in Steam and the console opens when the game starts.
          </p>
          <p>
            Typing a setting&apos;s name with no value prints its current value. Typing <code>find</code> followed by a word lists every command that mentions it, which is the quickest way to check whether a name from an old guide still exists.
          </p>

          <h2>Lobby, match and practice commands</h2>
          <p>Moving over from a CS:GO lobby? Invite your friends through Play. To change match rules, start a private practice session or use a server you control. The lobby leader cannot change Valve matchmaking rules.</p>
          <ul>
            <li>Start a private match with <Link href="/commands/mp-warmup-end">mp_warmup_end</Link>. Use <Link href="/commands/mp-restartgame">mp_restartgame</Link> when you want to reset the score.</li>
            <li>Set up a <Link href="/guides/how-to-play-cs2-workshop-maps">Workshop practice map</Link>, then <Link href="/commands/bot-kick">clear bots</Link> or <Link href="/commands/bot-mimic">mirror your inputs</Link>.</li>
            <li>In a live match, adjust your own <Link href="/commands/player-ping">team ping bind</Link> or <Link href="/commands/viewmodel-offset-x">viewmodel position</Link> without changing the server.</li>
          </ul>
          <h2>What changed from CS:GO</h2>
          <p>Counter-Strike 2 kept the console but not every command. These are the changes that catch most people out when they paste an old config:</p>
          <ul>
            <li>
              <strong>Crosshair.</strong> The system was rebuilt in September 2026. Bar size is now set in pixels with <Link href="/commands/cl-crosshair-length">cl_crosshair_length</Link>, <Link href="/commands/cl-crosshair-thickness">cl_crosshair_thickness</Link> and <Link href="/commands/cl-crosshair-gap">cl_crosshair_gap</Link>, and <Link href="/commands/cl-crosshairstyle">cl_crosshairstyle</Link> has ten styles with new numbering.
            </li>
            <li>
              <strong>Network overlay.</strong> <code>net_graph</code> does not exist. Use the telemetry settings such as <Link href="/commands/cl-hud-telemetry-ping-show">cl_hud_telemetry_ping_show</Link>; the short-lived <code>cq_netgraph</code> was deleted in February 2024.
            </li>
            <li>
              <strong>Interpolation and rates.</strong> <Link href="/commands/cl-interp">cl_interp</Link> is read-only, <code>cl_updaterate</code> and <code>cl_cmdrate</code> are gone, and buffering is set with <Link href="/commands/cl-net-buffer-ticks">cl_net_buffer_ticks</Link>.
            </li>
            <li>
              <strong>Weapon hand.</strong> <code>cl_righthand</code> was replaced by <Link href="/commands/cl-prefer-lefthanded">cl_prefer_lefthanded</Link> and the <Link href="/commands/switchhands">switchhands</Link> command.
            </li>
            <li>
              <strong>Jump-throw binds.</strong> Since August 2024, binds that combine more than one movement or attack action are ignored unless the cheat-protected <Link href="/commands/cl-allow-multi-input-binds">cl_allow_multi_input_binds</Link> is enabled on your own server.
            </li>
          </ul>

          <h2>Client settings, server settings and sv_cheats</h2>
          <p>
            Commands fall into three groups. Client settings, such as crosshair, viewmodel, radar and audio options, are yours and work everywhere. Server settings, mostly those starting with <code>mp_</code>, <code>sv_</code> or <code>bot_</code>, only take effect when you host the game or administer the server. Cheat-protected commands additionally need <Link href="/commands/sv-cheats">sv_cheats 1</Link>, which can only be enabled on a private or practice server. None of them can be used to gain an advantage in matchmaking, and nothing listed here is a cheat for other people&apos;s servers.
          </p>
          <p>
            To keep your settings, put them in a text file named <code>autoexec.cfg</code> in the game&apos;s <code>game/csgo/cfg</code> folder and load it with <Link href="/commands/exec">exec</Link>.
          </p>
        </article>

        <aside className="space-y-6">
          {searchTool?.status === "live" && (
            <div className="panel p-5">
              <h2 className="display text-base font-semibold">Just need one command?</h2>
              <p className="mt-2 text-sm text-mute">The command search tool is the same index in a compact form, built for quick look-ups and copying.</p>
              <Link href="/cs2-console-commands" className="btn btn-primary btn-sm mt-4">Open command search</Link>
            </div>
          )}
          <div className="panel p-5">
            <h2 className="display text-base font-semibold">About this list</h2>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-dim">Last reviewed</dt><dd className="mono text-silver"><time dateTime={COMMANDS_UPDATED}>{COMMANDS_UPDATED}</time></dd></div>
              <div><dt className="text-dim">Verified against</dt><dd className="text-mute">CS2 build {VERIFIED_BUILD.patch}, dated {VERIFIED_BUILD.date}</dd></div>
              <div>
                <dt className="text-dim">Sources</dt>
                <dd>
                  <ul className="mt-1 space-y-1">
                    <li><a href={SRC.convars} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">Convar dump of the live build (SteamDatabase GameTracking-CS2)</a></li>
                    <li><a href={SRC.commands} rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">Command dump of the live build (SteamDatabase GameTracking-CS2)</a></li>
                    <li><a href="https://www.counter-strike.net/news/updates" rel="noopener nofollow" target="_blank" className="break-words text-blue-2 underline underline-offset-2">Official Counter-Strike 2 release notes (Valve)</a></li>
                  </ul>
                </dd>
              </div>
            </dl>
          </div>
          <Notice>CS2Police is independent and not affiliated with Valve or Steam. Commands can change with any game update; each page shows the date it was last checked.</Notice>
        </aside>
      </div>

      <JsonLd data={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Commands", path: "/commands" }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: TITLE,
          description: DESCRIPTION,
          url: abs("/commands"),
          dateModified: COMMANDS_UPDATED,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: COMMANDS.length,
            itemListElement: COMMANDS.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: abs(`/commands/${c.slug}`) })),
          },
        }}
      />
    </div>
  );
}
