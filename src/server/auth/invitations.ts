import { AppError } from "@/shared/errors";
import {
  AcceptInvitationInputSchema,
  CreateInvitationInputSchema,
  type AcceptInvitationInput,
  type AssignableRole,
  type CreateInvitationInput,
  type Invitation,
  type InvitationStatus,
} from "@/shared/schemas/member";
import { parseOrThrow } from "@/shared/validation";

import type { Pool } from "../data/client";
import { withTx } from "../data/tx";
import { isUniqueViolation, isUuid, notFound, type ServiceContext } from "../services/context";

import { startSession } from "./accounts";
import { hashPassword } from "./password";
import { hashToken, newToken } from "./tokens";

/**
 * Invite links (ADR 0022, LLD-backend 4.9; TEST-PLAN S61-02 to S61-04): single use, expiring, for
 * the admin or member role. The link carries a random token; only its hash is kept. Every way a
 * link can fail to work (unknown, expired, revoked, used) gets the same `invite_invalid`, so
 * links cannot be probed.
 */

const HOUR_MS = 3_600_000;
const EMAIL_CONSTRAINT = "app_user_email_key";

type InvitationRow = {
  id: string;
  role: AssignableRole;
  created_at: Date;
  expires_at: Date;
  created_by: string | null;
  created_by_name: string | null;
};

const toInvitation = (row: InvitationRow): Invitation => ({
  id: row.id,
  role: row.role,
  createdAt: row.created_at.toISOString(),
  expiresAt: row.expires_at.toISOString(),
  createdBy:
    row.created_by && row.created_by_name
      ? { id: row.created_by, name: row.created_by_name }
      : null,
});

const invalidLink = () => new AppError("invite_invalid", "This invite link does not work");

/** A new link's token (shown once) and what it is, for `ttlHours` hours. */
export async function createInvitation(
  ctx: ServiceContext,
  input: CreateInvitationInput,
  ttlHours: number,
): Promise<{ token: string; invitation: Invitation }> {
  const { role } = parseOrThrow(CreateInvitationInputSchema, input);
  const token = newToken();
  const now = ctx.now();
  const id = ctx.newId();
  const expires = new Date(now.getTime() + ttlHours * HOUR_MS);
  await ctx.pool.query(
    `insert into invitation (id, workspace_id, token_hash, role, created_by, created_at, expires_at)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, ctx.workspaceId, hashToken(token), role, ctx.actorId, now, expires],
  );
  const { rows } = await ctx.pool.query<{ name: string }>(
    "select name from app_user where id = $1",
    [ctx.actorId],
  );
  const maker = rows[0];
  return {
    token,
    invitation: {
      id,
      role,
      createdAt: now.toISOString(),
      expiresAt: expires.toISOString(),
      createdBy: maker && ctx.actorId ? { id: ctx.actorId, name: maker.name } : null,
    },
  };
}

/** Links that still work, newest first; never their tokens. */
export async function listInvitations(ctx: ServiceContext): Promise<Invitation[]> {
  const { rows } = await ctx.pool.query<InvitationRow>(
    `select i.id, i.role, i.created_at, i.expires_at, i.created_by, u.name as created_by_name
       from invitation i left join app_user u on u.id = i.created_by
      where i.workspace_id = $1 and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > $2
      order by i.created_at desc, i.id`,
    [ctx.workspaceId, ctx.now()],
  );
  return rows.map(toInvitation);
}

export async function revokeInvitation(ctx: ServiceContext, id: string): Promise<void> {
  if (!isUuid(id)) throw notFound(`invitation ${id}`);
  const { rowCount } = await ctx.pool.query(
    `update invitation set revoked_at = $3
      where workspace_id = $1 and id = $2 and accepted_at is null and revoked_at is null`,
    [ctx.workspaceId, id, ctx.now()],
  );
  if (!rowCount) throw notFound(`invitation ${id}`);
}

/** What a working link is for: the workspace's name and the role. */
export async function invitationStatus(
  pool: Pool,
  token: string,
  options: { now: () => Date },
): Promise<InvitationStatus> {
  const { rows } = await pool.query<{ role: AssignableRole; workspace_name: string }>(
    `select i.role, w.name as workspace_name
       from invitation i join workspace w on w.id = i.workspace_id and w.status = 'active'
      where i.token_hash = $1 and i.accepted_at is null and i.revoked_at is null
        and i.expires_at > $2`,
    [hashToken(token), options.now()],
  );
  const row = rows[0];
  if (!row) throw invalidLink();
  return { workspaceName: row.workspace_name, role: row.role };
}

/**
 * Joins with a link: makes the person, adds them with the link's role, uses the link up and
 * signs them in, in one transaction with the link's row locked, so of two joins at once exactly
 * one succeeds.
 */
export async function acceptInvitation(
  pool: Pool,
  token: string,
  input: AcceptInvitationInput,
  options: { now: () => Date; newId: () => string },
): Promise<{ token: string; userId: string; workspaceId: string }> {
  const data = parseOrThrow(AcceptInvitationInputSchema, input);
  const now = options.now();
  const link = await pool.query<{ id: string; workspace_id: string }>(
    `select id, workspace_id from invitation
      where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > $2`,
    [hashToken(token), now],
  );
  if (!link.rows[0]) throw invalidLink();
  // Hashed only for a link that works, outside the transaction, so the row is held briefly.
  const passwordHash = await hashPassword(data.password);
  try {
    return await withTx(pool, async (db) => {
      const { rows } = await db.query<{ id: string; workspace_id: string; role: AssignableRole }>(
        `select id, workspace_id, role from invitation
          where token_hash = $1 and accepted_at is null and revoked_at is null and expires_at > $2
          for update`,
        [hashToken(token), now],
      );
      const invitation = rows[0];
      if (!invitation) throw invalidLink();
      const userId = options.newId();
      await db.query(
        `insert into app_user (id, email, name, password_hash, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $5)`,
        [userId, data.email, data.name, passwordHash, now],
      );
      await db.query(
        "insert into membership (workspace_id, user_id, role, created_at) values ($1, $2, $3, $4)",
        [invitation.workspace_id, userId, invitation.role, now],
      );
      await db.query(
        `update invitation set accepted_at = $3, accepted_by = $4
          where workspace_id = $1 and id = $2`,
        [invitation.workspace_id, invitation.id, now, userId],
      );
      const session = await startSession(db, userId, now);
      return { token: session, userId, workspaceId: invitation.workspace_id };
    });
  } catch (error) {
    if (isUniqueViolation(error, EMAIL_CONSTRAINT)) {
      throw new AppError("email_taken", "Email already in use", [
        { path: "email", message: "email_taken" },
      ]);
    }
    throw error;
  }
}
