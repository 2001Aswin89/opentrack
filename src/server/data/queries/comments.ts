import type { Comment } from "@/shared/schemas/comment";

import type { Db } from "../tx";

/** Comment queries (LLD-backend 4.10). Every one leads with `workspace_id`. */

const COLUMNS = "id, task_id, author_id, body, created_at, updated_at, deleted_at";

const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value));

function toComment(row: Record<string, unknown>): Comment {
  const deletedAt = row.deleted_at === null ? null : iso(row.deleted_at);
  return {
    id: String(row.id),
    taskId: String(row.task_id),
    authorId: row.author_id === null ? null : String(row.author_id),
    // A deleted comment's text is never sent out, though the row keeps it until the purge.
    body: deletedAt === null ? String(row.body) : "",
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    deletedAt,
  };
}

/** Oldest first; `limit + 1` rows so the caller can tell whether more follow. */
export async function listComments(
  db: Db,
  workspaceId: string,
  taskId: string,
  offset: number,
  limit: number,
): Promise<Comment[]> {
  const { rows } = await db.query(
    `select ${COLUMNS} from comment
      where workspace_id = $1 and task_id = $2
      order by created_at, id
      offset $3 limit $4`,
    [workspaceId, taskId, offset, limit + 1],
  );
  return rows.map(toComment);
}

export async function findComment(
  db: Db,
  workspaceId: string,
  id: string,
  lock = false,
): Promise<(Comment & { rawDeleted: boolean }) | undefined> {
  const { rows } = await db.query(
    `select ${COLUMNS} from comment where workspace_id = $1 and id = $2 ${lock ? "for update" : ""}`,
    [workspaceId, id],
  );
  const row = rows[0];
  return row ? { ...toComment(row), rawDeleted: row.deleted_at !== null } : undefined;
}

export async function insertComment(db: Db, workspaceId: string, comment: Comment): Promise<void> {
  await db.query(
    `insert into comment (id, workspace_id, task_id, author_id, body, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $6)`,
    [comment.id, workspaceId, comment.taskId, comment.authorId, comment.body, comment.createdAt],
  );
}

export async function updateCommentBody(
  db: Db,
  workspaceId: string,
  id: string,
  body: string,
  at: string,
): Promise<Comment> {
  const { rows } = await db.query(
    `update comment set body = $3, updated_at = $4
      where workspace_id = $1 and id = $2 returning ${COLUMNS}`,
    [workspaceId, id, body, at],
  );
  return toComment(rows[0] ?? {});
}

export async function softDeleteComment(
  db: Db,
  workspaceId: string,
  id: string,
  at: string,
): Promise<void> {
  await db.query(
    "update comment set deleted_at = $3, updated_at = $3 where workspace_id = $1 and id = $2",
    [workspaceId, id, at],
  );
}
