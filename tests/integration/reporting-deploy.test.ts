import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { can, SENSITIVE } from "@/lib/rbac";
import { POST } from "@/app/api/admin/reporting-release/route";
import { reportingKey } from "@/lib/reporting-build";
import { releaseState } from "@/lib/reporting-release";

const log = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin", async orig => ({
  ...await orig<typeof import("@/lib/admin")>(),
  adminRoute: (perm: string, handler: (ctx: unknown) => Promise<Response>) => (req: NextRequest) => {
    expect(perm).toBe("reporting.release");
    return handler({ auth: { user: { id: "owner-test" } }, req, log });
  },
}));

async function clear() {
  await db.setting.deleteMany({ where: { key: reportingKey } });
  await db.rateLimit.deleteMany({ where: { key: reportingKey } });
}
const hook = "https://api.render.com/deploy/srv-test?key=synthetic";
const send = (url: string) => POST(new NextRequest("http://localhost:3000/api/admin/reporting-release", {
  method: "POST", body: JSON.stringify({ target: "previous", version: "original", confirmation: "REVERT", reason: "Test change", hook: url }),
}), { params: Promise.resolve({}) });
beforeEach(async () => {
  await clear();
  vi.stubEnv("RENDER_SERVICE_ID", "srv-test");
  vi.stubEnv("RENDER_DEPLOY_HOOK_URL", "");
});
afterEach(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await clear(); });

it("only allows owner operations with the same service and never records credentials", async () => {
  expect(can("ADMIN", "reporting.release")).toBe(false);
  expect(can("OWNER", "reporting.release")).toBe(true);
  expect(SENSITIVE).toContain("reporting.release");
  const request = vi.fn().mockResolvedValue(new Response("{}", { status: 201 }));
  vi.stubGlobal("fetch", request);
  for (const wrong of [hook.replace("srv-test", "srv-other"), hook.replace("api.render.com", "other.invalid")])
    expect((await send(wrong)).status).toBe(400);
  expect((await send(hook)).status).toBe(200);
  expect((await send(hook)).status).toBe(409);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledWith(hook, expect.objectContaining({ method: "POST", redirect: "error" }));
  expect((await releaseState()).desired).toBe("previous");
  expect(JSON.stringify(log.mock.calls)).not.toContain("synthetic");
});
it("restores the original selection if Render rejects a deploy", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })));
  expect((await send(hook)).status).toBe(502);
  expect((await releaseState()).desired).toBe("corrected");
});
