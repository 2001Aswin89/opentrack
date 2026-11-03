import * as z from "zod/mini";

/**
 * Comments on a task (LLD-backend 4.10). Bodies are markdown, shown with the description's
 * renderer. A deleted comment stays in the timeline as "comment deleted", without its text.
 */

export const COMMENT_MAX_LENGTH = 10_000;

export const CommentSchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  /** Who wrote it; null once the person is gone (members arrive in M2.5). */
  authorId: z.nullable(z.string()),
  /** Empty for a deleted comment. */
  body: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.nullable(z.iso.datetime()),
});

export type Comment = z.infer<typeof CommentSchema>;

export const CommentInputSchema = z.strictObject({
  body: z.string().check(z.trim(), z.minLength(1), z.maxLength(COMMENT_MAX_LENGTH)),
});

export type CommentInput = z.input<typeof CommentInputSchema>;

/** Comments shown before "Show earlier comments"; the timeline starts from the newest page. */
export const COMMENT_PAGE_SIZE = 50;

/** Edited when changed after it was written (the timeline's "edited" marker). */
export const isEdited = (comment: Comment) =>
  comment.deletedAt === null && comment.updatedAt !== comment.createdAt;
