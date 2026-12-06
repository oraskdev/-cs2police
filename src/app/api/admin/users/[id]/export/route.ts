import { adminRoute } from "@/lib/admin";
import { actorFromAuth, download, exportUserData } from "@/lib/admin/users";

/** JSON download of one user's own data (users.export, re-auth required). Audited as user.export. */
export const GET = adminRoute<{ id: string }>("users.export", async ({ auth, params, req }) => {
  const data = await exportUserData(await actorFromAuth(auth), params.id);
  return download(req, `cs2police-user-${params.id}.json`, "application/json", JSON.stringify(data, null, 2));
});
