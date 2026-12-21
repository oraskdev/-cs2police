import { db } from "./db";
import { env } from "./env";
import { reportingKey } from "./reporting-build";

export function serviceHook(value?: string) {
  if (!value) return null;
  const service = process.env.RENDER_SERVICE_ID;
  if (!service || !/^srv-[a-z0-9]+$/.test(service)) return null;
  try {
    const u = new URL(value);
    const key = u.searchParams.get("key");
    if (u.origin !== "https://api.render.com" || u.username || u.password || u.pathname !== "/deploy/" + service || !key || !/^[A-Za-z0-9_-]+$/.test(key)) return null;
    return `https://api.render.com/deploy/${service}?key=${key}`;
  } catch { return null; }
}

export function configuredHook() { return serviceHook(env.renderDeployHookUrl); }

export async function releaseState() {
  const row = await db.setting.findUnique({ where: { key: reportingKey } });
  return {
    desired: row?.value === "previous" ? "previous" : "corrected",
    version: row?.updatedAt.toISOString() ?? "original",
  };
}
