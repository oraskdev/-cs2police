import { z } from "zod";
import { adminRoute } from "@/lib/admin";
import { body, fail, json } from "@/lib/http";
import { actorOf } from "@/lib/admin/content";
import { SETTING_META, isSettingKey, maskSetting, resetSetting, updateSetting } from "@/lib/admin/ops";

const managed = (key: string) => (isSettingKey(key) ? SETTING_META[key].managedAt : undefined);

/** OWNER only + fresh TOTP re-auth (`settings.write` is a sensitive permission). Typed validation happens in the library. */
export const PUT = adminRoute<{ key: string }>("settings.write", async ({ auth, params, req, log }) => {
  const key = decodeURIComponent(params.key);
  if (managed(key)) return fail(400, `This setting is managed at ${managed(key)}.`, "managed_elsewhere");
  const b = await body(req, z.object({ value: z.unknown(), reason: z.string().max(500).optional() }));
  const r = await updateSetting(key, b.value, actorOf(auth, log), b.reason?.trim() || undefined);
  return json({ key: r.key, value: maskSetting(r.key, r.value), changed: r.changed });
});

export const DELETE = adminRoute<{ key: string }>("settings.write", async ({ auth, params, log }) => {
  const key = decodeURIComponent(params.key);
  if (managed(key)) return fail(400, `This setting is managed at ${managed(key)}.`, "managed_elsewhere");
  return json(await resetSetting(key, actorOf(auth, log)));
});
