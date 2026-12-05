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
