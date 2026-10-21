import { z } from "@/shared/zod";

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
  }),
  z.object({ type: z.literal("task.deleted") }),
]);

export type ActivityPayload = z.infer<typeof ActivityPayloadSchema>;

export const ActivitySchema = z.object({
  id: z.uuid(),
  taskId: z.uuid(),
  actorId: z.string().nullable(),
  payload: ActivityPayloadSchema,
  createdAt: z.iso.datetime(),
});

export type Activity = z.infer<typeof ActivitySchema>;
