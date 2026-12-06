import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { EMBEDDABLE, isEmbeddable } from "@/tools/embeddable";
import { Mark } from "@/components/Logo";
import { EmbedClient } from "@/components/EmbedClient";
import { getSetting } from "@/lib/settings";
import { clientIp } from "@/lib/session";
import { recordWidgetLoad, resolveWidget } from "@/lib/widgets";
import { attributionUrl } from "@/lib/widget-snippets";

/**
 * Embeddable tools (iframe). Client-side tools only (see src/tools/embeddable.ts). Not indexed.
 * `?w=<widget id>` ties the frame to a tracked widget: the load is counted per day per referring host,
 * and a disabled or unknown id shows a link to the tool instead of the tool. Without `w` the embed works as before.
 * The "Powered by CS2Police" footer is part of this document, so a host page cannot remove or alter it.
 */
export const dynamicParams = false;
export function generateStaticParams() { return EMBEDDABLE.map((slug) => ({ slug })); }
export const metadata = { robots: { index: false, follow: true } };

export default async function Embed({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ w?: string | string[] }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  const C = TOOL_COMPONENTS[slug];
  if (!tool || tool.status !== "live" || !C || !isEmbeddable(slug)) notFound();

  const sp = await searchParams;
  const w = typeof sp.w === "string" ? sp.w.trim().slice(0, 40) : Array.isArray(sp.w) ? "invalid" : "";
  const overrides = ((await getSetting("tools.overrides").catch(() => ({}))) ?? {}) as Record<string, { disabled?: boolean }>;
  const toolOff = !!overrides[slug]?.disabled;

  let widgetId: string | null = null;
  let inactive = toolOff;
  if (w && !toolOff) {
    const found = await resolveWidget(w, slug).catch(() => ({ state: "inactive" as const, reason: "unknown" as const }));
    if (found.state === "active") {
      widgetId = found.widget.publicId;
      // Counting must never break the embed: a failure here is swallowed and the tool still renders.
      try {
        const h = await headers();
        await recordWidgetLoad(found.widget, { referer: h.get("referer"), ip: await clientIp() });
      } catch { /* not counted */ }
    } else {
      inactive = true;
    }
  }
  const link = attributionUrl(slug, widgetId ?? (w && /^W-[A-Z0-9]{10}$/.test(w) ? w : null));

  return (
    <main id="main" className="p-3">
      <EmbedClient widgetId={widgetId}>
        {inactive ? (
          <div className="panel p-5 text-center">
            <h1 className="display text-lg font-semibold">{tool.name}</h1>
            <p className="mt-2 text-sm text-mute">{toolOff ? "This tool is temporarily unavailable as an embed." : "This widget is not active."}</p>
            <a className="btn btn-primary mt-4 !whitespace-normal !py-2 text-center !leading-snug" href={link} target="_blank" rel="noopener">Open the tool on CS2Police</a>
          </div>
        ) : (
          <div className="panel min-w-0 p-4">
            <h1 className="display mb-3 text-lg font-semibold">{tool.name}</h1>
            <C />
          </div>
        )}
        <footer className="mt-2 flex justify-center">
          <a className="inline-flex min-h-9 max-w-full items-center gap-2 rounded-lg px-2 text-xs text-mute hover:text-silver" href={link} target="_blank" rel="noopener" data-cs2police-attribution="">
            <Mark size={20} className="shrink-0" />
            <span className="min-w-0">Powered by <span className="display font-bold text-silver">CS2<span className="text-blue">Police</span></span><span className="sr-only">: open {tool.name} on CS2Police.com</span></span>
          </a>
        </footer>
      </EmbedClient>
    </main>
  );
}
