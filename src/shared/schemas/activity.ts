import * as z from "zod/mini";

/**
 * Per-task history (docs/LLD-backend.md 4.7). Names are snapshotted into the payload so history
 * stays readable after renames and deletions; descriptions are never copied wholesale.
 */

const StatusRefSchema = z.object({ id: z.uuid(), name: z.string() });

const ChangeSchema = z.object({ from: z.unknown(), to: z.unknown() });

export const ActivityPayloadSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("task.created"), title: z.string() }),
  z.object({ type: z.literal("task.updated"), changes: z.record(z.string(), ChangeSchema) }),
  z.object({
    type: z.literal("task.moved"),
    fromStatus: StatusRefSchema,
    toStatus: StatusRefSchema,
    /** Set when the task moved because its status was deleted (LLD-backend 4.5). */
    reason: z.optional(z.literal("status_deleted")),
  }),
  z.object({ type: z.literal("task.deleted") }),
  /** Brought back with Undo after a delete (QA round 1, S20-05). */
  z.object({ type: z.literal("task.restored") }),
  /** Completing a repeating task added the next one (S53-03). */
  z.object({
    type: z.literal("task.repeated"),
    next: z.object({ id: z.uuid(), key: z.string(), dueDate: z.iso.date() }),
  }),
]);

export type ActivityPayload = z.infer<typeof ActivityPayloadSchema>;

export const ActivitySchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  actorId: z.nullable(z.string()),
  payload: ActivityPayloadSchema,
  createdAt: z.iso.datetime(),
});

export type Activity = z.infer<typeof ActivitySchema>;
