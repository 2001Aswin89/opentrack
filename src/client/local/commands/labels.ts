import { AppError } from "@/shared/errors";
import { DEFAULT_LABEL_COLOR } from "@/shared/palette";
import { CreateLabelInputSchema, type CreateLabelInput, type Label } from "@/shared/schemas/label";
import { parseOrThrow } from "@/shared/validation";

import type { CommandContext } from "./context";

export function createLabelCommands(ctx: CommandContext) {
  const { data, store, newId } = ctx;

  function listLabels(): Label[] {
    const labels = [...data().labels].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    return structuredClone(labels);
  }

  /** Label names are unique per workspace, ignoring case. */
  function createLabel(input: CreateLabelInput): Label {
    const parsed = parseOrThrow(CreateLabelInputSchema, input);
    const wanted = parsed.name.toLocaleLowerCase();
    if (data().labels.some((l) => l.name.toLocaleLowerCase() === wanted)) {
      throw new AppError("label_exists", `Label ${parsed.name} exists`, [
        { path: "name", message: "label_exists" },
      ]);
    }
    const label: Label = {
      id: newId(),
      name: parsed.name,
      color: parsed.color ?? DEFAULT_LABEL_COLOR,
      version: 1,
    };
    store.update((d) => ({ ...d, labels: [...d.labels, label] }));
    return structuredClone(label);
  }

  return { listLabels, createLabel };
}
