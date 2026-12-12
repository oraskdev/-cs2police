import { cache } from "react";
import { LIVE_TOOLS } from "@/tools/registry";
import { enabledModuleTools } from "@/lib/faceit";
import { getSetting } from "@/lib/settings";
import type { ToolMeta } from "@/tools/types";

/**
 * Tools that currently have a working, indexable page: live tools plus enabled module tools, minus anything switched
 * off in the admin. Featured tools (admin override) sort first. Shared by /tools and the department pages.
 */
export const visibleTools = cache(async (): Promise<ToolMeta[]> => {
  const ov = ((await getSetting("tools.overrides").catch(() => ({}))) ?? {}) as Record<string, { disabled?: boolean; featuredOrder?: number }>;
  return [...LIVE_TOOLS, ...(await enabledModuleTools())]
    .filter((t) => !ov[t.slug]?.disabled)
    .sort((a, b) => (ov[a.slug]?.featuredOrder ?? 1000) - (ov[b.slug]?.featuredOrder ?? 1000));
});
