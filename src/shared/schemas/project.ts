import { z } from "@/shared/zod";

import { PROJECT_KEY_PATTERN } from "../domain/project-key";
import { PALETTE } from "../palette";

/** Project contract shared by the UI, the API and the demo store (docs/LLD-backend.md 3.2). */

export const PROJECT_NAME_MAX_LENGTH = 100;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 5000;

export const ProjectKeySchema = z.string().regex(PROJECT_KEY_PATTERN);

export const ProjectSchema = z.object({
  id: z.uuid(),
  key: ProjectKeySchema,
  name: z.string().min(1).max(PROJECT_NAME_MAX_LENGTH),
  description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH),
  color: z.enum(PALETTE),
  archivedAt: z.iso.datetime().nullable(),
  version: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectInputSchema = z
  .object({
    name: z.string().trim().min(1).max(PROJECT_NAME_MAX_LENGTH),
    key: ProjectKeySchema.optional(),
    description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH).default(""),
    color: z.enum(PALETTE).optional(),
  })
  .strict();

export type CreateProjectInput = z.input<typeof CreateProjectInputSchema>;

/**
 * The key cannot change after creation: task keys such as WEB-12 are shown and linked
 * (LLD-backend 4.3). `version` is the project version the edit is based on.
 */
export const UpdateProjectInputSchema = z
  .object({
    name: z.string().trim().min(1).max(PROJECT_NAME_MAX_LENGTH).optional(),
    description: z.string().max(PROJECT_DESCRIPTION_MAX_LENGTH).optional(),
    color: z.enum(PALETTE).optional(),
    version: z.number().int().positive(),
  })
  .strict();

export type UpdateProjectInput = z.input<typeof UpdateProjectInputSchema>;

/** Task counts, requested only by the project index (LLD-backend 4.4, R31). Top-level tasks. */
export type ProjectCounts = { taskCount: number; openTaskCount: number };

export type ProjectListItem = Project & Partial<ProjectCounts>;
