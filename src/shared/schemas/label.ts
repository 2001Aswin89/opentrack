import * as z from "zod/mini";

import { PALETTE } from "../palette";

/** Workspace-wide labels (docs/LLD-backend.md 3.2, 4.6). */

export const LABEL_NAME_MAX_LENGTH = 50;

export const LabelSchema = z.object({
  id: z.uuid(),
  name: z.string().check(z.minLength(1), z.maxLength(LABEL_NAME_MAX_LENGTH)),
  color: z.enum(PALETTE),
  version: z.int().check(z.positive()),
});

export type Label = z.infer<typeof LabelSchema>;

export const CreateLabelInputSchema = z.strictObject({
  name: z.string().check(z.trim(), z.minLength(1), z.maxLength(LABEL_NAME_MAX_LENGTH)),
  color: z.optional(z.enum(PALETTE)),
});

export type CreateLabelInput = z.input<typeof CreateLabelInputSchema>;

/** Rename or recolour; `version` is the label version the edit is based on (LLD-backend 4.6). */
export const UpdateLabelInputSchema = z.strictObject({
  name: z.optional(z.string().check(z.trim(), z.minLength(1), z.maxLength(LABEL_NAME_MAX_LENGTH))),
  color: z.optional(z.enum(PALETTE)),
  version: z.int().check(z.positive()),
});

export type UpdateLabelInput = z.input<typeof UpdateLabelInputSchema>;

/** A label and, when asked for, how many tasks use it (deleted tasks left out). */
export type LabelListItem = Label & { taskCount?: number };
