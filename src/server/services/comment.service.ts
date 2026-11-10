import type { Page } from "@/client/repositories";
import { can } from "@/shared/domain/permissions";
import { AppError } from "@/shared/errors";
import { clampPageSize, parseOffsetCursor } from "@/shared/pagination";
import {
  COMMENT_PAGE_SIZE,
  CommentInputSchema,
  type Comment,
  type CommentInput,
} from "@/shared/schemas/comment";
import { parseOrThrow } from "@/shared/validation";

import {
  findComment,
  insertComment,
  listComments as selectComments,
  softDeleteComment,
  updateCommentBody,
} from "../data/queries/comments";
import { findTask } from "../data/queries/tasks";
import { withWorkspaceTx, type Db } from "../data/tx";

import { isUuid, notFound, type ServiceContext } from "./context";
import { requireWritableProject } from "./project.service";

/**
 * Comments on tasks (LLD-backend 4.10), with the browser store's rules: oldest first, only the
 * author edits or deletes one, a deleted comment stays as a marker without its text, and archived
 * projects take no comments. Moderation by admins comes with roles (M2.5).
 */

async function requireLiveTask(db: Db, ctx: ServiceContext, taskId: string) {
  const task = isUuid(taskId) ? await findTask(db, ctx.workspaceId, taskId) : undefined;
  if (!task) throw notFound(`task ${taskId}`);
  return task;
}

/**
 * A live comment the caller may change, on a task that still takes comments: their own, or, to
 * delete, anyone's when their role moderates comments (owners and admins, S61-06). A caller
 * whose role is not known moderates nothing.
 */
async function requireOwnComment(
  db: Db,
  ctx: ServiceContext,
  id: string,
  options: { moderating?: boolean } = {},
): Promise<Comment> {
  const comment = isUuid(id) ? await findComment(db, ctx.workspaceId, id, true) : undefined;
  if (!comment || comment.rawDeleted) throw notFound(`comment ${id}`);
  const own = comment.authorId !== null && comment.authorId === ctx.actorId;
  const moderates =
    options.moderating && ctx.role !== undefined && can(ctx.role, "comment.moderate");
  if (!own && !moderates) {
    throw new AppError("forbidden", "Only the author can change a comment");
  }
  const task = await requireLiveTask(db, ctx, comment.taskId);
  await requireWritableProject(db, ctx, task.projectId);
  return comment;
}

export async function listComments(
  ctx: ServiceContext,
  taskId: string,
  options: { cursor?: string; limit?: number } = {},
): Promise<Page<Comment>> {
  const offset = parseOffsetCursor(options.cursor);
  if (offset === null) throw new AppError("bad_request", "Invalid cursor");
  const limit = clampPageSize(options.limit ?? COMMENT_PAGE_SIZE);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireLiveTask(db, ctx, taskId);
    const rows = await selectComments(db, ctx.workspaceId, taskId, offset, limit);
    const more = rows.length > limit;
    return { data: rows.slice(0, limit), nextCursor: more ? String(offset + limit) : null };
  });
}

export async function createComment(
  ctx: ServiceContext,
  taskId: string,
  input: CommentInput,
): Promise<Comment> {
  const { body } = parseOrThrow(CommentInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    const task = await requireLiveTask(db, ctx, taskId);
    await requireWritableProject(db, ctx, task.projectId);
    const at = ctx.now().toISOString();
    const comment: Comment = {
      id: ctx.newId(),
      taskId: task.id,
      authorId: ctx.actorId,
      body,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
    };
    await insertComment(db, ctx.workspaceId, comment);
    return comment;
  });
}

/** Last write wins: a comment has one author, so there is no one to conflict with. */
export async function updateComment(
  ctx: ServiceContext,
  id: string,
  input: CommentInput,
): Promise<Comment> {
  const { body } = parseOrThrow(CommentInputSchema, input);
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireOwnComment(db, ctx, id);
    return updateCommentBody(db, ctx.workspaceId, id, body, ctx.now().toISOString());
  });
}

export async function deleteComment(ctx: ServiceContext, id: string): Promise<void> {
  await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    await requireOwnComment(db, ctx, id, { moderating: true });
    await softDeleteComment(db, ctx.workspaceId, id, ctx.now().toISOString());
  });
}
