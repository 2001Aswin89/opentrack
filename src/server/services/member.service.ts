import { AppError } from "@/shared/errors";
import {
  UpdateMemberInputSchema,
  type Member,
  type Role,
  type UpdateMemberInput,
} from "@/shared/schemas/member";
import { parseOrThrow } from "@/shared/validation";

import { withTx, type Db } from "../data/tx";

import { isUuid, notFound, type ServiceContext } from "./context";

/**
 * The workspace's members (LLD-backend 4.9; TEST-PLAN S61-05). Who may call these is decided by
 * the permission table; the rules here are about the member: there is one owner, who cannot be
 * demoted or removed, and removing someone keeps their work but ends their sessions and
 * unassigns their tasks.
 */

type MemberRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  joined_at: Date;
};

const toMember = (row: MemberRow): Member => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: row.role,
  joinedAt: row.joined_at.toISOString(),
});

const ROLE_ORDER =
  "case m.role when 'owner' then 0 when 'admin' then 1 when 'member' then 2 else 3 end";

export async function listMembers(ctx: ServiceContext): Promise<Member[]> {
  const { rows } = await ctx.pool.query<MemberRow>(
    `select u.id, u.name, u.email::text as email, m.role, m.created_at as joined_at
       from membership m join app_user u on u.id = m.user_id
      where m.workspace_id = $1
      order by ${ROLE_ORDER}, lower(u.name), u.id`,
    [ctx.workspaceId],
  );
  return rows.map(toMember);
}

/** The member to change, locked for this transaction; the owner is never changed here. */
async function requireChangeable(db: Db, ctx: ServiceContext, userId: string): Promise<MemberRow> {
  const { rows } = await db.query<MemberRow>(
    `select u.id, u.name, u.email::text as email, m.role, m.created_at as joined_at
       from membership m join app_user u on u.id = m.user_id
      where m.workspace_id = $1 and m.user_id = $2
      for update of m`,
    [ctx.workspaceId, userId],
  );
  const member = rows[0];
  if (!member) throw notFound(`member ${userId}`);
  if (member.role === "owner") {
    throw new AppError("last_owner", "The owner cannot be demoted or removed");
  }
  return member;
}

export async function changeMemberRole(
  ctx: ServiceContext,
  userId: string,
  input: UpdateMemberInput,
): Promise<Member> {
  const { role } = parseOrThrow(UpdateMemberInputSchema, input);
  if (!isUuid(userId)) throw notFound(`member ${userId}`);
  return withTx(ctx.pool, async (db) => {
    const member = await requireChangeable(db, ctx, userId);
    await db.query("update membership set role = $3 where workspace_id = $1 and user_id = $2", [
      ctx.workspaceId,
      userId,
      role,
    ]);
    return toMember({ ...member, role });
  });
}

/**
 * Removes a member: their sessions end at once (a session needs a membership) and their tasks
 * become unassigned; the tasks and comments they wrote stay.
 */
export async function removeMember(ctx: ServiceContext, userId: string): Promise<void> {
  if (!isUuid(userId)) throw notFound(`member ${userId}`);
  await withTx(ctx.pool, async (db) => {
    await requireChangeable(db, ctx, userId);
    await db.query("delete from membership where workspace_id = $1 and user_id = $2", [
      ctx.workspaceId,
      userId,
    ]);
    await db.query(
      "update task set assignee_id = null where workspace_id = $1 and assignee_id = $2",
      [ctx.workspaceId, userId],
    );
    // In single mode a user belongs to one workspace; with no membership left, end their sessions.
    await db.query(
      `delete from session s where s.user_id = $1
         and not exists (select 1 from membership m where m.user_id = $1)`,
      [userId],
    );
  });
}
