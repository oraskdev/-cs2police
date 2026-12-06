import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ALL_TOOLS, getTool } from "@/tools/registry";
import { TOOL_COMPONENTS } from "@/tools/components";
import { ToolPage } from "@/components/ToolPage";
import { pageMeta } from "@/lib/seo";
import { getSetting } from "@/lib/settings";

export const dynamicParams = false;
export const revalidate = 300;

export function generateStaticParams() {
  return ALL_TOOLS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tool = getTool((await params).slug);
  if (!tool) return {};
  // Tools switched off in the admin are noindex as well as out of the sitemap.
  const disabled = !!(await getSetting("tools.overrides").catch(() => ({} as Record<string, { disabled?: boolean }>)))[tool.slug]?.disabled;
  return pageMeta({ title: tool.title, description: tool.description, path: `/${tool.slug}`, noindex: tool.status !== "live" || disabled });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const tool = getTool((await params).slug);
  if (!tool) notFound();
  const overrides = await getSetting("tools.overrides");
  const o = overrides[tool.slug];
  const Component = TOOL_COMPONENTS[tool.slug];
  const effective = o?.disabled ? { ...tool, status: "unavailable" as const, unavailableReason: "This tool has been temporarily disabled by the site team." } : tool;
  return <ToolPage tool={effective} notice={o?.notice}>{Component ? <Component /> : null}</ToolPage>;
}
