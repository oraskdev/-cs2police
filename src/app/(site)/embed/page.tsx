import Link from "next/link";
import { Notice } from "@/components/ui";
import { CopyButton } from "@/components/client-ui";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/embed";
export const metadata = docMeta({
  title: "Embed CS2Police Calculators on Your Website",
  description: "Add a free CS2 calculator to your site with one iframe: eDPI, cm/360, DPI, sensitivity, frame time, float and SteamID tools. Copy the snippet and credit.",
  path: PATH,
});

// The address shown in snippets is always the production site, wherever this page is rendered.
const SITE = "https://cs2police.com";

const TOOLS: { slug: string; name: string; height: number; what: string }[] = [
  { slug: "edpi-calculator", name: "eDPI calculator", height: 420, what: "Effective DPI from mouse DPI and in-game sensitivity." },
  { slug: "cm-360-calculator", name: "cm/360 calculator", height: 460, what: "Mouse travel for a full 360° turn." },
  { slug: "mouse-dpi-converter", name: "Mouse DPI converter", height: 440, what: "Keep the same aim when changing mouse DPI." },
  { slug: "cs2-sensitivity-converter", name: "CS2 sensitivity converter", height: 520, what: "Convert sensitivity between CS2 and other shooters." },
  { slug: "cs2-frame-time-calculator", name: "CS2 frame time calculator", height: 420, what: "Frames per second to milliseconds per frame and refresh intervals." },
  { slug: "cs2-float-calculator", name: "CS2 float calculator", height: 520, what: "Float value to exterior, plus trade-up output float." },
  { slug: "steamid-converter", name: "SteamID converter", height: 480, what: "Convert between SteamID64, SteamID2 and SteamID3." },
];

const iframe = (slug: string, name: string, height: number) => `<iframe src="${SITE}/embed/${slug}" width="100%" height="${height}" loading="lazy" title="${name} by CS2Police"></iframe>`;
const credit = (slug: string, name: string) => `<p><a href="${SITE}/${slug}">${name} by CS2Police</a></p>`;

function Snippet({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="label !mb-0">{label}</span>
        <CopyButton value={code} />
      </div>
      <pre className="overflow-x-auto rounded-[10px] border border-line bg-[#0a121f] p-3 text-sm" tabIndex={0} aria-label={label}><code className="mono text-[#cfe1ff]">{code}</code></pre>
    </div>
  );
}

export default function Page() {
  const first = TOOLS[0];
  return (
    <DocPage path={PATH} crumb="Embed our tools" eyebrow="For site owners" h1="Embed CS2Police calculators"
      lead={<p>You can put a small set of CS2Police calculators on your own site, wiki or team page for free. Paste one iframe, keep the attribution link beneath it, and the tool runs in your visitor’s browser.</p>}
      aside={<Notice title="No sign-in, no tracking cookies">Embedded tools need no account and set no cookies. They do not include the report assistant, profile lookups or anything involving another player.</Notice>}>
      <article className="min-w-0">
        <section aria-labelledby="em-quick">
          <h2 id="em-quick" className="text-2xl font-bold">Copy and paste</h2>
          <p className="mt-2 text-[#cdd8ea]">Two parts: the iframe, and the attribution link that must stay visible directly below it.</p>
          <div className="mt-4 grid gap-4">
            <Snippet label="1. Embed code" code={iframe(first.slug, first.name, first.height)} />
            <Snippet label="2. Required attribution" code={credit(first.slug, first.name)} />
          </div>
          <p className="hint mt-2">The embed address always follows the pattern <code className="mono">{SITE}/embed/&lt;tool-slug&gt;</code>. Swap the slug to embed a different calculator from the list below.</p>
        </section>

        <section aria-labelledby="em-list" className="mt-10">
          <h2 id="em-list" className="text-2xl font-bold">Embeddable calculators</h2>
          <p className="mt-2 text-[#cdd8ea]">These are the most-used calculators. The full list of embeddable tools, live previews, an auto-resizing snippet and tracked widgets with load counts are on the <Link className="text-blue-2 underline underline-offset-2" href="/widgets">widgets page</Link>. Pages that are not on that list refuse to load inside a frame.</p>
          <ul className="mt-4 grid gap-3">
            {TOOLS.map((t) => (
              <li key={t.slug} className="panel min-w-0 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="display text-base font-semibold"><Link className="hover:text-blue-2 hover:underline" href={`/${t.slug}`}>{t.name}</Link></h3>
                    <p className="mt-0.5 text-sm text-mute">{t.what}</p>
                    <p className="mono mt-1 break-all text-xs text-dim">/embed/{t.slug} · suggested height {t.height}px</p>
                  </div>
                  <CopyButton value={`${iframe(t.slug, t.name, t.height)}\n${credit(t.slug, t.name)}`} label="Copy embed + credit" />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="prose-cs mt-10">
          <h2>Sizing and options</h2>
          <ul>
            <li><strong>Width:</strong> keep <code>width="100%"</code>. The tools adapt to the width of the column they are placed in.</li>
            <li><strong>Height:</strong> use the suggested height as a starting point and increase it if your column is narrow, since the layout stacks on small screens.</li>
            <li><strong>Lazy loading:</strong> keep <code>loading="lazy"</code> so the embed does not slow your page down.</li>
            <li><strong>Title:</strong> keep a descriptive <code>title</code> attribute so screen-reader users know what the frame contains.</li>
            <li><strong>Border:</strong> add <code>style="border:0"</code> if your site’s styles draw a frame border.</li>
          </ul>

          <h2>Attribution (required)</h2>
          <p>Each embed must be accompanied by a visible, clickable link to the tool’s page on CS2Police, placed directly next to the iframe — for example “eDPI calculator by CS2Police”. The link must be a normal followable link: do not hide it, shrink it to be unreadable, or add <code>rel="nofollow"</code>. You can restyle the text to match your site.</p>

          <h2>Usage terms</h2>
          <ul>
            <li><strong>Free</strong> for personal, community and commercial sites. No registration or API key.</li>
            <li><strong>Use the iframe as provided.</strong> Do not copy the tool’s code, proxy or re-host it, remove any CS2Police credit shown inside the frame, or overlay it with your own content or adverts.</li>
            <li><strong>Do not imply endorsement.</strong> Embedding a tool does not make CS2Police a partner or sponsor of your site. CS2Police is independent and not affiliated with Valve or Steam; please do not suggest otherwise.</li>
            <li><strong>Not on harmful sites.</strong> Embeds are not permitted on pages that sell or promote cheats, report-bot or account-boosting services, gambling, or content that harasses or targets individuals.</li>
            <li><strong>No automation.</strong> Do not load embeds by script in bulk or scrape their output. See the <Link href="/acceptable-use">acceptable use policy</Link>.</li>
            <li><strong>Provided as is.</strong> Embeds can change, move or be withdrawn, and we may block a site that breaks these terms. Calculator results are for information; see the <Link href="/disclaimer">disclaimer</Link>.</li>
            <li><strong>Privacy.</strong> An embedded tool does its calculations in the visitor’s browser, needs no sign-in and sets no cookies. As with any iframe, the visitor’s browser requests the frame from our server.</li>
          </ul>

          <h2>Questions</h2>
          <p>If you would like to embed a calculator that is not on the list, or you run a large site and want to check anything first, <Link href="/contact">get in touch</Link>. Logo files for linking to us are in the <Link href="/media-kit">media kit</Link>.</p>
        </div>
      </article>
    </DocPage>
  );
}
