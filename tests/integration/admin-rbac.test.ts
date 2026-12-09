import { describe, expect, it } from "vitest";
import type { Role } from "@prisma/client";
import { can, PERMISSIONS, ROLE_RANK, SENSITIVE, STAFF_ROLES, type Permission } from "@/lib/rbac";
import { HttpError } from "@/lib/session";
import {
  addNote, addRiskFlag, assignRole, bulkApply, bulkPreview, deleteUser, exportUserData, grantPremium, promoteBySteamId, resetTwoFactor,
  resolveRiskFlag, revokePremium, revokeSessions, sendNotice, setRestriction, suspendUser, unsuspendUser, type Actor,
} from "@/lib/admin/users";
import { replyToTicket, updateTicket } from "@/lib/admin/support";

const ALL: Role[] = ["USER", "ANALYST", "CONTENT_EDITOR", "SUPPORT", "ADMIN", "OWNER"];

/** Every permission used by the Users, Staff, Support, Audit and Search modules, with the only roles that may hold it. */
const EXPECTED: Partial<Record<Permission, Role[]>> = {
  "admin.access": ["ANALYST", "CONTENT_EDITOR", "SUPPORT", "ADMIN", "OWNER"],
  "users.read": ["SUPPORT", "ADMIN", "OWNER"],
  "users.read_aggregate": ["ANALYST", "SUPPORT", "ADMIN", "OWNER"],
  "users.moderate": ["SUPPORT", "ADMIN", "OWNER"],
  "users.notify": ["SUPPORT", "ADMIN", "OWNER"],
  "users.entitle": ["ADMIN", "OWNER"],
  "users.export": ["ADMIN", "OWNER"],
  "users.delete": ["ADMIN", "OWNER"],
  "users.bulk": ["ADMIN", "OWNER"],
  "roles.assign": ["OWNER"],
  "staff.manage": ["OWNER"],
  "support.read": ["SUPPORT", "ADMIN", "OWNER"],
  "support.reply": ["SUPPORT", "ADMIN", "OWNER"],
  "audit.read": ["ADMIN", "OWNER"],
  "audit.export": ["OWNER"],
  "cases.read": ["SUPPORT", "ADMIN", "OWNER"],
  "finance.read": ["ADMIN", "OWNER"],
  "giveaway.read": ["SUPPORT", "ADMIN", "OWNER"],
  "giveaway.manage": ["ADMIN", "OWNER"],
  "feedback.read": ["SUPPORT", "CONTENT_EDITOR", "ADMIN", "OWNER"],
  "feedback.moderate": ["SUPPORT", "CONTENT_EDITOR", "ADMIN", "OWNER"],
};

describe("RBAC matrix", () => {
  for (const [perm, allowed] of Object.entries(EXPECTED) as [Permission, Role[]][]) {
    it(`${perm} is granted to exactly ${allowed.join(", ")}`, () => {
      for (const role of ALL) expect(can(role, perm), `${role} → ${perm}`).toBe(allowed.includes(role));
    });
  }

  it("ordinary users, anonymous visitors and unknown roles hold no permission at all", () => {
    for (const perm of Object.keys(PERMISSIONS) as Permission[]) {
      expect(can("USER", perm), `USER → ${perm}`).toBe(false);
      expect(can(null, perm)).toBe(false);
      expect(can(undefined, perm)).toBe(false);
      expect(can("SUPERUSER" as Role, perm)).toBe(false);
    }
  });

  it("under-privileged staff are denied the escalation paths", () => {
    for (const role of ["ANALYST", "CONTENT_EDITOR"] as Role[]) {
      for (const perm of ["users.read", "users.moderate", "users.notify", "users.entitle", "users.export", "users.delete", "users.bulk", "roles.assign", "staff.manage", "support.read", "support.reply", "audit.read", "audit.export"] as Permission[]) {
        expect(can(role, perm), `${role} → ${perm}`).toBe(false);
      }
    }
    for (const perm of ["users.entitle", "users.export", "users.delete", "users.bulk", "roles.assign", "staff.manage", "audit.read", "audit.export", "finance.read"] as Permission[]) {
      expect(can("SUPPORT", perm), `SUPPORT → ${perm}`).toBe(false);
    }
    for (const perm of ["roles.assign", "staff.manage", "audit.export"] as Permission[]) expect(can("ADMIN", perm), `ADMIN → ${perm}`).toBe(false);
  });

  it("destructive and privileged permissions require a fresh re-authentication", () => {
    for (const perm of ["roles.assign", "users.delete", "users.export", "users.bulk", "users.entitle", "audit.export", "staff.manage"] as Permission[]) expect(SENSITIVE).toContain(perm);
  });

  it("role ranks order USER < SUPPORT < ADMIN < OWNER and every staff role outranks USER", () => {
    expect(ROLE_RANK.USER).toBeLessThan(ROLE_RANK.SUPPORT);
    expect(ROLE_RANK.SUPPORT).toBeLessThan(ROLE_RANK.ADMIN);
    expect(ROLE_RANK.ADMIN).toBeLessThan(ROLE_RANK.OWNER);
    for (const r of STAFF_ROLES) expect(ROLE_RANK[r]).toBeGreaterThan(ROLE_RANK.USER);
  });
});

/**
 * The library functions re-check the permission themselves (defence in depth behind adminRoute),
 * before touching the database, so a missing route guard can never become a privilege escalation.
 */
describe("business functions refuse actors without the permission", () => {
  const R = "A perfectly valid reason";
  const calls: { name: string; perm: Permission; run: (a: Actor) => Promise<unknown> }[] = [
    { name: "suspendUser", perm: "users.moderate", run: (a) => suspendUser(a, "x", R) },
    { name: "unsuspendUser", perm: "users.moderate", run: (a) => unsuspendUser(a, "x", R) },
    { name: "setRestriction", perm: "users.moderate", run: (a) => setRestriction(a, "x", "reporting", true, R) },
    { name: "revokeSessions", perm: "users.moderate", run: (a) => revokeSessions(a, "x", R) },
    { name: "addNote", perm: "users.moderate", run: (a) => addNote(a, "x", "note body") },
    { name: "addRiskFlag", perm: "users.moderate", run: (a) => addRiskFlag(a, "x", "flag_x", R) },
    { name: "resolveRiskFlag", perm: "users.moderate", run: (a) => resolveRiskFlag(a, "x", "flag_x", R) },
    { name: "sendNotice", perm: "users.notify", run: (a) => sendNotice(a, "x", { subject: "Subject", body: "Message body" }, R) },
    { name: "grantPremium", perm: "users.entitle", run: (a) => grantPremium(a, "x", R) },
    { name: "revokePremium", perm: "users.entitle", run: (a) => revokePremium(a, "x", "e", R) },
    { name: "exportUserData", perm: "users.export", run: (a) => exportUserData(a, "x") },
    { name: "deleteUser", perm: "users.delete", run: (a) => deleteUser(a, "x", R) },
    { name: "bulkPreview", perm: "users.bulk", run: (a) => bulkPreview(a, "suspend", ["x"]) },
    { name: "bulkApply", perm: "users.bulk", run: (a) => bulkApply(a, "suspend", ["x"], R) },
    { name: "assignRole", perm: "roles.assign", run: (a) => assignRole(a, "x", "ADMIN", R) },
    { name: "promoteBySteamId", perm: "staff.manage", run: (a) => promoteBySteamId(a, "76561198000079998", "ADMIN", R) },
    { name: "resetTwoFactor", perm: "staff.manage", run: (a) => resetTwoFactor(a, "x", R) },
    { name: "replyToTicket", perm: "support.reply", run: (a) => replyToTicket(a, "x", "Reply body") },
    { name: "updateTicket", perm: "support.reply", run: (a) => updateTicket(a, "x", { status: "CLOSED" }) },
  ];

  for (const c of calls) {
    it(`${c.name} requires ${c.perm}`, async () => {
      for (const role of ALL.filter((r) => !can(r, c.perm))) {
        const err = await c.run({ id: `synthetic-${role}`, role }).then(() => null, (e: unknown) => e);
        expect(err, `${role} must be refused`).toBeInstanceOf(HttpError);
        expect((err as HttpError).status, `${role} → ${c.name}`).toBe(403);
        expect((err as HttpError).code).toBe("forbidden");
      }
    });
  }
});
