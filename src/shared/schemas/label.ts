import { z } from "@/shared/zod";

import { PALETTE } from "../palette";

/** Workspace-wide labels (docs/LLD-backend.md 3.2, 4.6). */

export const LABEL_NAME_MAX_LENGTH = 50;

export const LabelSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LABEL_NAME_MAX_LENGTH),
  color: z.enum(PALETTE),
  version: z.number().int().positive(),
});

export type Label = z.infer<typeof LabelSchema>;

export const CreateLabelInputSchema = z
  .object({
    name: z.string().trim().min(1).max(LABEL_NAME_MAX_LENGTH),
    color: z.enum(PALETTE).optional(),
  })
  .strict();

export type CreateLabelInput = z.input<typeof CreateLabelInputSchema>;
