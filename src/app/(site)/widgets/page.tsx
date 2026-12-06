import Link from "next/link";
import { Notice } from "@/components/ui";
import { getTool } from "@/tools/registry";
import { EMBEDDABLE_TOOLS } from "@/tools/embeddable";
import { CATEGORY_LABEL } from "@/tools/types";
import { WIDGET_MAX_PER_USER } from "@/lib/widget-snippets";
import { embedPath, iframeSnippet, scriptSnippet } from "@/lib/widget-snippets";
import { PreviewFrame, Snippet } from "@/components/account/WidgetsClient";
import { DocPage, docMeta } from "../privacy/doc";

const PATH = "/widgets";
export const metadata = docMeta({
  title: "Free CS2 Widgets for Your Website",
  description: "Add free CS2 calculators and config builders to your own site: copy one snippet, or sign in with Steam for a tracked widget with load counts.",
  path: PATH,
});

const TOOLS = EMBEDDABLE_TOOLS.map((e) => ({ ...e, tool: getTool(e.slug) })).filter((e) => e.tool && e.tool.status === "live").map((e) => ({ slug: e.slug, height: e.height, name: e.tool!.name, blurb: e.tool!.blurb, category: CATEGORY_LABEL[e.tool!.category] }));

export default function Page() {
  const first = TOOLS[0];
  return (
    <DocPage path={PATH} crumb="Widgets" eyebrow="For site owners" h1="Free CS2 widgets for your website" wide
      lead={<p>Put a CS2Police calculator, config builder or reference on your own site, wiki or team page. It is free, runs in your visitor’s browser, and shows a small “Powered by CS2Police” link that leads back to the tool.</p>}>
      <div className="grid min-w-0 gap-10">
        <section aria-labelledby="wd-how" className="min-w-0">
          <h2 id="wd-how" className="text-2xl font-bold">How it works</h2>
          <div className="mt-4 grid min-w-0 gap-4 md:grid-cols-2">
            <div className="panel min-w-0 p-4 sm:p-5">
              <h3 className="display text-lg font-semibold">Quick embed, no account</h3>
              <p className="mt-2 text-sm text-[#cdd8ea]">Copy the snippet next to any tool in the gallery below and paste it into your page. Nothing to register. You get no statistics.</p>
            </div>
            <div className="panel min-w-0 p-4 sm:p-5">
              <h3 className="display text-lg font-semibold">Tracked widget, free account</h3>
              <p className="mt-2 text-sm text-[#cdd8ea]">Sign in with Steam, create up to {WIDGET_MAX_PER_USER} widgets and see how often each one is loaded and from which sites. Sign-in uses Steam’s own login page; we never see your Steam password.</p>
              <Link className="btn btn-primary mt-4 !whitespace-normal !py-2 text-center !leading-snug" href="/dashboard?tab=widgets" rel="nofollow">Create a tracked widget</Link>
            </div>
          </div>
        </section>

        {first && (
          <section aria-labelledby="wd-snip" className="min-w-0">
            <h2 id="wd-snip" className="text-2xl font-bold">Two ways to paste it</h2>
            <p className="mt-2 max-w-3xl text-[#cdd8ea]">Both show the same widget. The first resizes itself to fit the tool; the second is a plain iframe with a fixed height and needs no script.</p>
            <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
              <Snippet label="Auto-resizing (div + small script)" code={scriptSnippet({ slug: first.slug })} />
              <Snippet label="Plain iframe" code={iframeSnippet({ slug: first.slug, name: first.name, height: first.height })} />
            </div>
            <ul className="mt-4 grid max-w-3xl gap-1.5 text-sm text-mute">
              <li>• The script is one small dependency-free file. It only creates the frame and sets its height; it reads nothing from your page.</li>
              <li>• For a tracked widget, the snippet in your dashboard already contains its id (for example <code className="mono text-[#cfe1ff]">data-cs2police-widget="W-…"</code> or <code className="mono text-[#cfe1ff]">?w=W-…</code>).</li>
              <li>• If your site sends a Content-Security-Policy, allow <code className="mono text-[#cfe1ff]">https://cs2police.com</code> in <code className="mono text-[#cfe1ff]">frame-src</code> and, for the script version, in <code className="mono text-[#cfe1ff]">script-src</code>.</li>
            </ul>
          </section>
        )}

        <section aria-labelledby="wd-gallery" className="min-w-0">
          <h2 id="wd-gallery" className="text-2xl font-bold">Embeddable tools</h2>
          <p className="mt-2 max-w-3xl text-[#cdd8ea]">{TOOLS.length} tools can be embedded. All of them work entirely in the browser. Tools that look up Steam profiles or bans, the report assistant and anything tied to an account cannot be embedded.</p>
          <ul className="mt-5 grid min-w-0 gap-4">
            {TOOLS.map((t, i) => (
              <li key={t.slug} className="panel min-w-0 p-4 sm:p-5">
                <div className="min-w-0">
                  <h3 className="display text-lg font-semibold"><Link className="hover:text-blue-2 hover:underline" href={`/${t.slug}`}>{t.name}</Link></h3>
                  <p className="mt-0.5 text-sm text-mute">{t.blurb}</p>
                  <p className="mt-1 text-xs text-dim">{t.category} · suggested height {t.height}px</p>
                </div>
                <div className="mt-3 grid min-w-0 gap-3">
                  <Snippet label={`Iframe snippet: ${t.name}`} code={iframeSnippet({ slug: t.slug, name: t.name, height: t.height })} />
                  <PreviewFrame src={embedPath(t.slug)} title={`${t.name} live preview`} height={t.height} open={i === 0} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="wd-terms" className="min-w-0 max-w-3xl">
          <h2 id="wd-terms" className="text-2xl font-bold">Terms of use, in plain words</h2>
          <div className="prose-cs">
            <ul>
              <li><strong>It is free.</strong> Personal, community and commercial sites can all use the widgets. There is no paid tier.</li>
              <li><strong>The attribution stays visible.</strong> Every widget shows “Powered by CS2Police” with our logo and a link to the tool. Do not hide it, cover it, crop the frame to cut it off, or change where it leads.</li>
              <li><strong>Use the snippet as given.</strong> Do not copy, proxy or re-host the tool, and do not place your own content or adverts on top of it.</li>
              <li><strong>We may disable abusive widgets.</strong> That includes widgets on pages that sell or promote cheats, report bots or boosting, pages that harass people, and widgets loaded in bulk by scripts. A disabled widget shows a link to the tool instead of the tool.</li>
              <li><strong>No uptime guarantee.</strong> Widgets are provided as they are. A tool can change, move or be withdrawn, and the service can be unavailable. Results are for information only; see the <Link href="/disclaimer">disclaimer</Link>.</li>
              <li><strong>No endorsement.</strong> Using a widget does not make CS2Police a partner or sponsor of your site. CS2Police is independent and not affiliated with Valve or Steam.</li>
            </ul>
            <h2>What we record</h2>
            <ul>
              <li>For a tracked widget: a count of loads per day, grouped by the hostname of the page that embedded it (taken from the browser’s Referer header). Nothing else from the request is stored.</li>
              <li>No cookies are set by an embedded tool, and no visitor identifier is kept. To keep the counts honest, repeated loads from one network address within a minute are not counted; the address is only used as a short-lived one-way hash for that check.</li>
              <li>A quick embed without a widget id is not counted at all.</li>
            </ul>
            <h2>Building something yourself?</h2>
            <p>The same calculations are available as JSON through the free <Link href="/developers">developer API</Link>. General rules for using the site are in the <Link href="/acceptable-use">acceptable use policy</Link>, and logo files are in the <Link href="/media-kit">media kit</Link>.</p>
          </div>
          <div className="mt-6"><Notice title="Questions or a problem with a widget">Use the <Link className="underline" href="/contact">contact form</Link>. If a widget is being misused on someone else’s site, tell us through <Link className="underline" href="/report-abuse">report abuse</Link>.</Notice></div>
        </section>
      </div>
    </DocPage>
  );
}
