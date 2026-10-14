import { z } from "zod";

/** Per-project ordered statuses (docs/LLD-backend.md 3.2, 4.5). */

export const STATUS_CATEGORIES = ["todo", "active", "done"] as const;
export type StatusCategory = (typeof STATUS_CATEGORIES)[number];

export const STATUS_NAME_MAX_LENGTH = 50;
export const MAX_STATUSES_PER_PROJECT = 20;

export const StatusSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  name: z.string().min(1).max(STATUS_NAME_MAX_LENGTH),
  category: z.enum(STATUS_CATEGORIES),
  position: z.string().min(1),
  version: z.number().int().positive(),
});

export type Status = z.infer<typeof StatusSchema>;
