import * as z from "zod/mini";

import { PROJECT_KEY_PATTERN } from "../domain/project-key";
import { PALETTE } from "../palette";

/** Project contract shared by the UI, the API and the demo store (docs/LLD-backend.md 3.2). */

export const PROJECT_NAME_MAX_LENGTH = 100;
export const PROJECT_DESCRIPTION_MAX_LENGTH = 5000;

export const ProjectKeySchema = z.string().check(z.regex(PROJECT_KEY_PATTERN));

const descriptionSchema = z.string().check(z.maxLength(PROJECT_DESCRIPTION_MAX_LENGTH));
const nameInputSchema = z
  .string()
  .check(z.trim(), z.minLength(1), z.maxLength(PROJECT_NAME_MAX_LENGTH));

export const ProjectSchema = z.object({
  id: z.uuid(),
  key: ProjectKeySchema,
  name: z.string().check(z.minLength(1), z.maxLength(PROJECT_NAME_MAX_LENGTH)),
  description: descriptionSchema,
  color: z.enum(PALETTE),
  archivedAt: z.nullable(z.iso.datetime()),
  version: z.int().check(z.positive()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectInputSchema = z.strictObject({
  name: nameInputSchema,
  key: z.optional(ProjectKeySchema),
  description: z._default(descriptionSchema, ""),
  color: z.optional(z.enum(PALETTE)),
});

export type CreateProjectInput = z.input<typeof CreateProjectInputSchema>;

/**
 * The key cannot change after creation: task keys such as WEB-12 are shown and linked
 * (LLD-backend 4.3). `version` is the project version the edit is based on.
 */
export const UpdateProjectInputSchema = z.strictObject({
  name: z.optional(nameInputSchema),
  description: z.optional(descriptionSchema),
  color: z.optional(z.enum(PALETTE)),
  version: z.int().check(z.positive()),
});

export type UpdateProjectInput = z.input<typeof UpdateProjectInputSchema>;

/** Task counts, requested only by the project index (LLD-backend 4.4, R31). Top-level tasks. */
export type ProjectCounts = { taskCount: number; openTaskCount: number };

export type ProjectListItem = Project & Partial<ProjectCounts>;
