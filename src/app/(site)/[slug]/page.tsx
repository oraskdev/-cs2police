import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ALL_TOOLS, getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { ToolPage } from "@/components/ToolPage";
import { pageMeta } from "@/lib/seo";
import { freeToolTitle, freeToolDescription } from "@/tools/free-seo";
import { getSetting } from "@/lib/settings";
import { faceitEnabled } from "@/lib/faceit";
import { withAlternates } from "@/lib/i18n-seo";

export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  return ALL_TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tool = getTool((await params).slug);
  if (!tool) return {};
  // Optional-module tools have no page at all while their module is off.
  if (tool.module === "faceit" && !(await faceitEnabled())) return { title: "Page not found", robots: { index: false, follow: false } };
  // Tools switched off in the admin are noindex as well as out of the sitemap.
  const disabled = !!(await getSetting("tools.overrides").catch(() => ({} as Record<string, { disabled?: boolean }>)))[tool.slug]?.disabled;
  // The live report page is /report-now. Keep this tool working, but don't let it compete in search.
  if (tool.slug === "report-cs2-player") return pageMeta({ title: "Report a CS2 player", description: tool.description, path: "/report-now", noindex: true });
  const available = (tool.status === "live" || !!tool.module) && !disabled;
  // Reviewed translations join the hreflang cluster (spec section 30); unchanged while none are reviewed.
  return withAlternates(pageMeta({ title: available ? freeToolTitle(tool) : tool.title, description: available ? freeToolDescription(tool) : tool.description, path: `/${tool.slug}`, noindex: !available }), `/${tool.slug}`);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();
  if (tool.module === "faceit" && !(await faceitEnabled())) notFound();
  const overrides = await getSetting("tools.overrides");
  const o = overrides[tool.slug];
  const Component = TOOL_COMPONENTS[tool.slug];
  const base = tool.module ? { ...tool, status: "live" as const, unavailableReason: undefined } : tool;
  const effective = o?.disabled ? { ...tool, status: "unavailable" as const, unavailableReason: "This tool has been temporarily disabled by the site team." } : base;
  return <ToolPage tool={effective} notice={o?.notice}>{Component ? <Component /> : null}</ToolPage>;
}
