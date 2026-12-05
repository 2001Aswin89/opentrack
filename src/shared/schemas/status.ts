import * as z from "zod/mini";

/** Per-project ordered statuses (docs/LLD-backend.md 3.2, 4.5). */

export const STATUS_CATEGORIES = ["todo", "active", "done"] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const STATUS_NAME_MAX_LENGTH = 50;
export const MAX_STATUSES_PER_PROJECT = 20;

export const StatusSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string().check(z.minLength(1), z.maxLength(STATUS_NAME_MAX_LENGTH)),
  category: z.enum(STATUS_CATEGORIES),
  position: z.string().check(z.minLength(1)),
  version: z.int().check(z.positive()),
});

export type Status = z.infer<typeof StatusSchema>;

/** New statuses are added at the end of the project's list (LLD-backend 4.5). */
export const CreateStatusInputSchema = z.strictObject({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(STATUS_NAME_MAX_LENGTH)),
  category: z.enum(STATUS_CATEGORIES),
});

export type CreateStatusInput = z.input<typeof CreateStatusInputSchema>;

/** Place the status after afterId or before beforeId, like a task move. */
export const ReorderStatusInputSchema = z.strictObject({
  afterId: z.optional(z.nullable(z.uuid())),
  beforeId: z.optional(z.nullable(z.uuid())),
});

export type ReorderStatusInput = z.input<typeof ReorderStatusInputSchema>;

/**
 * Rename or change category (LLD-backend 4.5); `version` is the status version the edit is based
 * on. A category change makes the tasks in the status done or not done to match.
 */
export const UpdateStatusInputSchema = z.strictObject({
  name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(STATUS_NAME_MAX_LENGTH))),
  category: z.optional(z.enum(STATUS_CATEGORIES)),
  version: z.int().check(z.positive()),
});

export type UpdateStatusInput = z.input<typeof UpdateStatusInputSchema>;

/** A status is deleted only after its tasks move to another status of the same project. */
export const DeleteStatusInputSchema = z.strictObject({ moveTasksTo: z.uuid() });

export type DeleteStatusInput = z.input<typeof DeleteStatusInputSchema>;

/** At most this many live tasks move in one status deletion (LLD-backend 4.5). */
export const MAX_TASKS_MOVED_ON_DELETE = 1000;
