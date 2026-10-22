import type * as z from "zod/mini";

import { AppError } from "./errors";

/** Parses with a zod schema, turning failures into a `validation_failed` AppError. */
export function parseOrThrow<Schema extends z.ZodMiniType>(
  schema: Schema,
  value: unknown,
): z.output<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(
    "validation_failed",
    "Validation failed",
    result.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  );
}
