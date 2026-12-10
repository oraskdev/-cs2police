import Link from "next/link";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/media-kit";
export const metadata = docMeta({
  title: "CS2Police Media Kit: Logo, Colours and Brand Rules",
  description: "Download the CS2Police logo, wordmark and social templates, and see the brand colours, typography, naming rules and independence statement for coverage.",
  path: PATH,
});

const PALETTE = [
  { name: "Midnight navy", hex: "#0B111B", use: "Page background", light: false },
  { name: "Panel", hex: "#142238", use: "Cards and surfaces", light: false },
  { name: "Electric blue", hex: "#428DFF", use: "Accent, links, “POLICE” in the wordmark", light: true },
  { name: "Silver", hex: "#E6EDF7", use: "Primary text, “CS2” in the wordmark", light: true },
  { name: "Restrained red", hex: "#FF6B6B", use: "Errors and destructive actions only", light: true },
];

const ASSETS = [
  { file: "logo-horizontal.svg", name: "Horizontal logo", note: "Mark + wordmark, for dark backgrounds", bg: "#0B111B", w: 372, h: 64 },
  { file: "logo-horizontal-light.svg", name: "Horizontal logo — light", note: "For white or light backgrounds", bg: "#FFFFFF", w: 372, h: 64 },
  { file: "wordmark.svg", name: "Wordmark", note: "Text only, for dark backgrounds", bg: "#0B111B", w: 300, h: 64 },
  { file: "mark.svg", name: "Mark", note: "Shield, crosshair and tick — full colour", bg: "#142238", w: 64, h: 64 },
  { file: "mark-mono.svg", name: "Mark — single colour", note: "Uses currentColor when inlined; recolour freely to one solid colour", bg: "#E6EDF7", w: 64, h: 64 },
  { file: "social-template.svg", name: "Social preview template", note: "1200 × 630, with a placeholder headline area", bg: "#0B111B", w: 1200, h: 630 },
  { file: "social-template-square.svg", name: "Square social template", note: "1080 × 1080, with a placeholder headline area", bg: "#0B111B", w: 1080, h: 1080 },
];

const INDEPENDENCE = "CS2Police is an independent community service. It is not affiliated with, endorsed by or connected to Valve Corporation, Steam or any law-enforcement agency. Counter-Strike and Steam are trademarks of Valve Corporation.";

export default function Page() {
  return (
    <DocPage path={PATH} crumb="Media kit" eyebrow="Brand" h1="CS2Police media kit" wide
      lead={<p>Everything you need to write about or link to CS2Police: the name, tagline, logo files, colours, typefaces and the independence statement we ask you to keep with any coverage.</p>}>
      <div className="grid gap-10">
        <section aria-labelledby="mk-name" className="grid gap-4 lg:grid-cols-2">
          <div className="panel min-w-0 p-5">
            <h2 id="mk-name" className="text-xl font-bold">Name</h2>
            <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-[#cdd8ea]">
              <li>Write <strong className="text-silver">CS2Police</strong> — one word, capital C, S and P. Use <strong className="text-silver">CS2Police.com</strong> when you mean the website address.</li>
              <li>In the wordmark only, the name is set in capitals as <span className="display font-bold text-silver">CS2<span className="text-blue">POLICE</span></span>.</li>
              <li>Not “CS2 Police”, “Cs2police”, “CS:2 Police” or “the CS2 Police”.</li>
              <li>Describe us as “an independent community project” or “an independent toolkit for CS2 players”.</li>
            </ul>
          </div>
          <div className="panel min-w-0 p-5">
            <h2 className="text-xl font-bold">Tagline</h2>
            <p className="eyebrow mt-4 !text-base">Play Fair. Fight Cheaters.</p>
            <p className="mt-3 text-sm leading-relaxed text-mute">Two sentences, each with a full stop. “Fight” means reporting honestly through official channels — never harassment, vigilantism or automated reporting.</p>
          </div>
        </section>

        <section aria-labelledby="mk-logo">
          <h2 id="mk-logo" className="text-2xl font-bold">Logo downloads</h2>
          <p className="mt-2 max-w-3xl text-mute">Original vector artwork (SVG). The mark is a shield with a crosshair and a tick: checking, not accusing. It is deliberately not a badge, crest or insignia of any police force, and it contains no Valve or Steam artwork.</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ASSETS.map((a) => (
              <li key={a.file} className="panel flex min-w-0 flex-col p-4">
                <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg border border-line p-4" style={{ background: a.bg }}>
                  {/* Our own static SVG asset; plain <img> keeps it a direct, downloadable file. */}
                  <img src={`/brand/${a.file}`} alt={`${a.name} preview`} width={a.w} height={a.h} loading="lazy" className="max-h-full w-auto max-w-full" style={a.file === "mark-mono.svg" ? { color: "#0B111B" } : undefined} />
                </div>
                <h3 className="display mt-3 text-base font-semibold">{a.name}</h3>
                <p className="mt-1 flex-1 text-sm text-mute">{a.note}</p>
                <a className="btn btn-ghost btn-sm mt-3 self-start" href={`/brand/${a.file}`} download>Download SVG<span className="sr-only"> — {a.name}</span></a>
              </li>
            ))}
          </ul>
          <p className="hint mt-3">The wordmark and templates use live text set in Chakra Petch with a system-font fallback. For print or where the font is not installed, convert the text to outlines after opening the file with the font available.</p>
        </section>

        <section aria-labelledby="mk-col">
          <h2 id="mk-col" className="text-2xl font-bold">Colour palette</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PALETTE.map((c) => (
              <li key={c.hex} className="panel min-w-0 overflow-hidden">
                <div className="flex h-24 items-end p-3" style={{ background: c.hex, borderBottom: "1px solid #24385A" }}>
                  <span className="mono text-sm font-bold" style={{ color: c.light ? "#0B111B" : "#E6EDF7" }}>{c.hex}</span>
                </div>
                <div className="p-3">
                  <h3 className="display text-base font-semibold">{c.name}</h3>
                  <p className="mt-1 text-sm text-mute">{c.use}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint mt-3">The brand is dark-first: silver text on midnight navy, with electric blue as the single accent. Red is used sparingly and never as a brand colour.</p>
        </section>

        <section aria-labelledby="mk-type">
          <h2 id="mk-type" className="text-2xl font-bold">Typography</h2>
          <ul className="mt-5 grid gap-4 lg:grid-cols-3">
            <li className="panel min-w-0 p-5">
              <p className="eyebrow">Display</p>
              <p className="display mt-2 text-3xl font-bold">Chakra Petch</p>
              <p className="mt-2 text-sm text-mute">Headlines, the wordmark and short labels. Weights 500–700.</p>
            </li>
            <li className="panel min-w-0 p-5">
              <p className="eyebrow">Text</p>
              <p className="mt-2 text-3xl font-bold" style={{ fontFamily: "var(--font-sans)" }}>Inter</p>
              <p className="mt-2 text-sm text-mute">Body copy, forms and interface text.</p>
            </li>
            <li className="panel min-w-0 p-5">
              <p className="eyebrow">Data</p>
              <p className="mono mt-2 text-3xl font-bold">JetBrains Mono</p>
              <p className="mt-2 text-sm text-mute">SteamIDs, numbers, console commands and code.</p>
            </li>
          </ul>
          <p className="hint mt-3">All three are open-source typefaces under the SIL Open Font License and are served from our own domain.</p>
        </section>

        <section aria-labelledby="mk-do" className="grid gap-4 lg:grid-cols-2">
          <div className="panel min-w-0 p-5">
            <h2 id="mk-do" className="text-xl font-bold">Do</h2>
            <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-[#cdd8ea]">
              <li><span className="font-bold text-ok" aria-hidden="true">✓ </span>Use the files as supplied, at any size, with clear space of at least half the mark’s width around them.</li>
              <li><span className="font-bold text-ok" aria-hidden="true">✓ </span>Use the dark-background logo on dark surfaces and the light version on white or pale surfaces.</li>
              <li><span className="font-bold text-ok" aria-hidden="true">✓ </span>Use the logo to link to CS2Police.com, to credit an embedded tool, or to illustrate an article about us.</li>
              <li><span className="font-bold text-ok" aria-hidden="true">✓ </span>Include the independence statement when describing what we do.</li>
              <li><span className="font-bold text-ok" aria-hidden="true">✓ </span>Keep the mark at 24 px or larger so the crosshair stays legible.</li>
            </ul>
          </div>
          <div className="panel min-w-0 p-5">
            <h2 className="text-xl font-bold">Don’t</h2>
            <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-[#cdd8ea]">
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t suggest that CS2Police is Valve, Steam, an anti-cheat provider or a police or government body.</li>
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t combine the logo with Valve, Steam or Counter-Strike logos, game artwork, or police badges and insignia.</li>
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t stretch, rotate, recolour (other than the single-colour mark), add effects to or redraw the logo.</li>
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t use the brand to imply that we endorse a product, a report-bot service, a cheat or a gambling site.</li>
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t use it on content that accuses or targets individual players, or to make any document look official.</li>
              <li><span className="font-bold text-danger" aria-hidden="true">✕ </span>Don’t say that CS2Police bans players, submits reports or guarantees outcomes. It does none of these.</li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="mk-ind" className="panel p-5">
          <h2 id="mk-ind" className="text-xl font-bold">Independence statement</h2>
          <p className="mt-2 text-sm text-mute">Please include this wording, or a faithful shorter version of it, wherever CS2Police is described:</p>
          <blockquote className="mt-3 border-l-[3px] border-blue pl-4 leading-relaxed text-[#cdd8ea]">{INDEPENDENCE}</blockquote>
          <p className="mt-4 text-sm text-mute">Short form: “CS2Police is an independent community project and is not affiliated with Valve or Steam.”</p>
        </section>

        <section aria-labelledby="mk-facts" className="panel p-5">
          <h2 id="mk-facts" className="text-xl font-bold">Facts for accurate coverage</h2>
          <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-[#cdd8ea] sm:grid-cols-2">
            <li>• CS2Police helps a player prepare one accurate report, which the player submits themselves through Steam or in-game.</li>
            <li>• It does not submit reports, run reporting accounts or automate reporting.</li>
            <li>• It cannot ban anyone and does not know the outcome of any report.</li>
            <li>• Profile and ban data comes from Steam’s official Web API and is shown as provided.</li>
            <li>• The tools are free. The only paid item is an optional one-time Enhanced Report for a single case.</li>
            <li>• Its own analytics are cookieless; private case notes are encrypted.</li>
          </ul>
          <p className="mt-4 text-sm text-mute">For sponsorships and collaborations, <Link className="text-blue-2 underline underline-offset-2" href="/contact?category=partnership#partnerships">contact the partnerships team</Link>.</p>
          <p className="mt-4 text-sm text-mute">More detail: <Link className="text-blue-2 underline underline-offset-2" href="/about">About &amp; methodology</Link>. Press questions and requests for other formats: <Link className="text-blue-2 underline underline-offset-2" href="/contact">contact us</Link> (category “Press”).</p>
        </section>
      </div>
    </DocPage>
  );
}
