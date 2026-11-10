import type { Role } from "../schemas/member";

/**
 * Who may do what (HLD 9, LLD-backend 4.1; TEST-PLAN S61-01). The one place permission decisions
 * are made: the API checks every route against it, and screens use it to leave out what a role
 * cannot do. Rules about the thing itself (your own comment, the owner's role) are in the
 * services.
 */

export const ACTIONS = [
  "workspace.read",
  "project.manage",
  "status.manage",
  "task.write",
  "label.manage",
  "comment.write",
  "comment.moderate",
  "export.run",
  "member.read",
  "member.manage",
] as const;
export type Action = (typeof ACTIONS)[number];

const EVERYTHING: readonly Action[] = ACTIONS;

const MATRIX: Record<Role, readonly Action[]> = {
  owner: EVERYTHING,
  // Owner-only acts (transferring ownership, deleting the workspace) are not actions yet; the
  // owner's own role is protected in the member service.
  admin: EVERYTHING,
  member: ["workspace.read", "task.write", "label.manage", "comment.write", "member.read"],
  guest: [],
};

export function can(role: Role, action: Action): boolean {
  return MATRIX[role].includes(action);
}

/** The table, for its snapshot test: changes to it are deliberate. */
export const PERMISSIONS: Readonly<Record<Role, readonly Action[]>> = MATRIX;
