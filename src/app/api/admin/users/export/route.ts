import { adminRoute, listParams } from "@/lib/admin";
import { toCsv } from "@/lib/http";
import { can } from "@/lib/rbac";
import { download, EXPORT_ROW_CAP, listUsers, parseUserFilters } from "@/lib/admin/users";

/**
 * CSV of the currently filtered user list (users.export, re-auth required).
 * Email is included only when verified; spend only for roles with finance.read. Never secrets, sessions or notes.
 */
export const GET = adminRoute("users.export", async ({ auth, req, log }) => {
  const sp = new URL(req.url).searchParams;
  const { get } = listParams(sp);
  const finance = can(auth.user.role, "finance.read");
  const filters = parseUserFilters(get, finance);
  const { rows, total } = await listUsers(filters, { skip: 0, take: EXPORT_ROW_CAP }, get("sort"));
  const out = rows.map((r) => ({
    id: r.id, steam_id: r.steamId, name: r.personaName, role: r.role, state: r.state, signed_up: r.createdAt, last_active: r.lastActiveAt ?? "",
    locale: r.locale, country: r.country ?? "", channel: r.acquisitionChannel ?? "", cases: r.cases, premium: r.premium ? "yes" : "no",
    restrict_reporting: r.restrictReporting ? "yes" : "no", restrict_checkout: r.restrictCheckout ? "yes" : "no", risk_flags: r.riskFlags.join(" "),
    verified_email: r.verifiedEmail ?? "", ...(finance ? { confirmed_spend_usd: (r.spendCents / 100).toFixed(2) } : {}),
  }));
  const cols = ["id", "steam_id", "name", "role", "state", "signed_up", "last_active", "locale", "country", "channel", "cases", "premium", "restrict_reporting", "restrict_checkout", "risk_flags", "verified_email", ...(finance ? ["confirmed_spend_usd"] : [])];
  const applied = Object.fromEntries([...sp.entries()].filter(([k]) => k !== "wrap" && k !== "page"));
  await log({ action: "users.export_csv", subjectType: "User", subjectId: "list", after: { rows: out.length, matching: total, truncated: total > out.length, filters: applied } });
  return download(req, `cs2police-users-${new Date().toISOString().slice(0, 10)}.csv`, "text/csv", toCsv(out, cols));
});
