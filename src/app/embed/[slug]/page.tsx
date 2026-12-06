import { notFound } from "next/navigation";
import { getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";

/** Embeddable calculators (iframe). Client-side tools only; attribution link is always shown. Not indexed. */
export const EMBEDDABLE = ["edpi-calculator", "cm-360-calculator", "mouse-dpi-converter", "cs2-sensitivity-converter", "cs2-frame-time-calculator", "cs2-float-calculator", "steamid-converter"];
export const dynamicParams = false;
export function generateStaticParams() { return EMBEDDABLE.map((slug) => ({ slug })); }
export const metadata = { robots: { index: false, follow: true } };

export default async function Embed({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = getTool(slug);
  const C = TOOL_COMPONENTS[slug];
  if (!tool || tool.status !== "live" || !C || !EMBEDDABLE.includes(slug)) notFound();
  return (
    <main id="main" className="p-3">
      <div className="panel p-4">
        <h1 className="display mb-3 text-lg font-semibold">{tool.name}</h1>
        <C />
      </div>
      <p className="mt-2 text-center text-xs text-dim">
        Calculator by <a className="text-blue-2 underline" href={`https://cs2police.com/${slug}?utm_source=embed&utm_medium=embed&utm_campaign=${slug}`} target="_blank" rel="noopener">CS2Police.com — {tool.name}</a>
      </p>
    </main>
  );
}
