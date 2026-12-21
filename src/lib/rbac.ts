import type { Role } from "@prisma/client";

/** Least-privilege permission matrix. Checked server-side on every admin endpoint. */
export const PERMISSIONS = {
  "admin.access": ["ANALYST", "CONTENT_EDITOR", "SUPPORT", "ADMIN", "OWNER"],
  "users.read": ["SUPPORT", "ADMIN", "OWNER"],
  "users.read_aggregate": ["ANALYST", "SUPPORT", "ADMIN", "OWNER"],
  "users.moderate": ["SUPPORT", "ADMIN", "OWNER"], // suspend, restrict, revoke sessions, notes, flags
  "users.entitle": ["ADMIN", "OWNER"],
  "users.export": ["ADMIN", "OWNER"],
  "users.delete": ["ADMIN", "OWNER"],
  "users.bulk": ["ADMIN", "OWNER"],
  "users.notify": ["SUPPORT", "ADMIN", "OWNER"],
  "roles.assign": ["OWNER"],
  "reporting.release": ["OWNER"],
  "cases.read": ["SUPPORT", "ADMIN", "OWNER"],
  "cases.moderate": ["SUPPORT", "ADMIN", "OWNER"],
  "monitoring.read": ["SUPPORT", "ANALYST", "ADMIN", "OWNER"],
  "finance.read": ["ADMIN", "OWNER"],
  "finance.manage": ["ADMIN", "OWNER"],
  "finance.export": ["ADMIN", "OWNER"],
  "analytics.read": ["ANALYST", "ADMIN", "OWNER"],
  "analytics.export": ["ANALYST", "ADMIN", "OWNER"],
  "content.read": ["CONTENT_EDITOR", "ADMIN", "OWNER"],
  "content.write": ["CONTENT_EDITOR", "ADMIN", "OWNER"],
  "content.publish": ["CONTENT_EDITOR", "ADMIN", "OWNER"],
  "tools.manage": ["ADMIN", "OWNER"],
  "jobs.read": ["ADMIN", "OWNER"],
  "jobs.manage": ["ADMIN", "OWNER"],
  "system.read": ["ADMIN", "OWNER"],
  "support.read": ["SUPPORT", "ADMIN", "OWNER"],
  "support.reply": ["SUPPORT", "ADMIN", "OWNER"],
  "settings.read": ["ADMIN", "OWNER"],
  "settings.write": ["OWNER"],
  "audit.read": ["ADMIN", "OWNER"],
  "audit.export": ["OWNER"],
  "staff.manage": ["OWNER"],
  "giveaway.read": ["SUPPORT", "ADMIN", "OWNER"],
  "giveaway.manage": ["ADMIN", "OWNER"], // settings, draw, disqualify, reveal contact details, export
  "feedback.read": ["SUPPORT", "CONTENT_EDITOR", "ADMIN", "OWNER"],
  "feedback.moderate": ["SUPPORT", "CONTENT_EDITOR", "ADMIN", "OWNER"], // approve/decline suggestions, roadmap status, remove abusive ratings
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role | null | undefined, perm: Permission): boolean {
  return !!role && (PERMISSIONS[perm] as readonly Role[]).includes(role);
}

/** Actions that require a fresh second-factor check (within the reauth window). */
export const SENSITIVE: Permission[] = ["reporting.release", "roles.assign", "users.delete", "users.export", "users.bulk", "users.entitle", "finance.manage", "settings.write", "audit.export", "staff.manage", "giveaway.manage"];

export const STAFF_ROLES: Role[] = ["ANALYST", "CONTENT_EDITOR", "SUPPORT", "ADMIN", "OWNER"];
export const ROLE_RANK: Record<Role, number> = { USER: 0, ANALYST: 1, CONTENT_EDITOR: 1, SUPPORT: 2, ADMIN: 3, OWNER: 4 };
