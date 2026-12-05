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
