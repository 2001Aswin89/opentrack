import { AppError } from "@/shared/errors";
import {
  COMMENT_PAGE_SIZE,
  CommentInputSchema,
  type Comment,
  type CommentInput,
} from "@/shared/schemas/comment";
import { parseOrThrow } from "@/shared/validation";

import type { Page } from "../../repositories";

import { notFound, type CommandContext } from "./context";

/**
 * Comments on tasks (LLD-backend 4.10): oldest first; only the author edits or deletes one, and a
 * deleted comment stays as a marker without its text. Archived projects are read-only.
 */
export function createCommentCommands(ctx: CommentContext) {
  const { data, store, newId, timestamp, currentUserId } = ctx;

  /** The task the comment belongs to, live and in a project that takes changes. */
  function requireCommentableTask(taskId: string) {
    const task = ctx.requireTask(taskId);
    ctx.requireWritableProject(task.projectId);
    return task;
  }

  function requireOwnComment(id: string): Comment {
    const comment = data().comments.find((c) => c.id === id && c.deletedAt === null);
    if (!comment) throw notFound(`comment ${id}`);
    if (comment.authorId !== currentUserId) {
      throw new AppError("forbidden", "Only the author can change a comment");
    }
    requireCommentableTask(comment.taskId);
    return comment;
  }

  const shown = (comment: Comment): Comment =>
    comment.deletedAt === null ? { ...comment } : { ...comment, body: "" };

  function listComments(
    taskId: string,
    options: { cursor?: string; limit?: number } = {},
  ): Page<Comment> {
    ctx.requireTask(taskId);
    const comments = data()
      .comments.filter((c) => c.taskId === taskId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .map(shown);
    return ctx.page(comments, options.cursor, options.limit ?? COMMENT_PAGE_SIZE);
  }

  function createComment(taskId: string, input: CommentInput): Comment {
    const { body } = parseOrThrow(CommentInputSchema, input);
    requireCommentableTask(taskId);
    const at = timestamp();
    const comment: Comment = {
      id: newId(),
      taskId,
      authorId: currentUserId,
      body,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
    };
    store.update((d) => ({ ...d, comments: [...d.comments, comment] }));
    return { ...comment };
  }

  function updateComment(id: string, input: CommentInput): Comment {
    const { body } = parseOrThrow(CommentInputSchema, input);
    const comment = requireOwnComment(id);
    const next: Comment = { ...comment, body, updatedAt: timestamp() };
    store.update((d) => ({ ...d, comments: d.comments.map((c) => (c.id === id ? next : c)) }));
    return { ...next };
  }

  function deleteComment(id: string): void {
    requireOwnComment(id);
    const at = timestamp();
    store.update((d) => ({
      ...d,
      comments: d.comments.map((c) => (c.id === id ? { ...c, deletedAt: at, updatedAt: at } : c)),
    }));
  }

  return { listComments, createComment, updateComment, deleteComment };
}

type CommentContext = Pick<
  CommandContext,
  | "data"
  | "store"
  | "newId"
  | "timestamp"
  | "currentUserId"
  | "requireTask"
  | "requireWritableProject"
  | "page"
>;
