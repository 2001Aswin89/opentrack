import { AppError } from "@/shared/errors";
import { DEFAULT_LABEL_COLOR } from "@/shared/palette";
import {
  CreateLabelInputSchema,
  UpdateLabelInputSchema,
  type CreateLabelInput,
  type Label,
  type LabelListItem,
  type UpdateLabelInput,
} from "@/shared/schemas/label";
import { parseOrThrow } from "@/shared/validation";

import { notFound, type CommandContext } from "./context";

/** Workspace labels (LLD-backend 4.6): names are unique ignoring case. */
export function createLabelCommands(ctx: CommandContext) {
  const { data, store, newId } = ctx;

  function listLabels(options: { includeCounts?: boolean } = {}): LabelListItem[] {
    const labels = [...data().labels].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
    if (!options.includeCounts) return structuredClone(labels);
    const counts = new Map<string, number>();
    for (const task of data().tasks) {
      if (task.deletedAt !== null) continue;
      for (const id of task.labelIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return structuredClone(
      labels.map((label) => ({ ...label, taskCount: counts.get(label.id) ?? 0 })),
    );
  }

  function requireLabel(id: string): Label {
    const label = data().labels.find((l) => l.id === id);
    if (!label) throw notFound(`label ${id}`);
    return label;
  }

  function assertNameFree(name: string, exceptId?: string) {
    const wanted = name.toLocaleLowerCase();
    if (data().labels.some((l) => l.id !== exceptId && l.name.toLocaleLowerCase() === wanted)) {
      throw new AppError("label_exists", `Label ${name} exists`, [
        { path: "name", message: "label_exists" },
      ]);
    }
  }

  function createLabel(input: CreateLabelInput): Label {
    const parsed = parseOrThrow(CreateLabelInputSchema, input);
    assertNameFree(parsed.name);
    const label: Label = {
      id: newId(),
      name: parsed.name,
      color: parsed.color ?? DEFAULT_LABEL_COLOR,
      version: 1,
    };
    store.update((d) => ({ ...d, labels: [...d.labels, label] }));
    return structuredClone(label);
  }

  /** Rename or recolour; rejected when based on an older version. */
  function updateLabel(id: string, input: UpdateLabelInput): Label {
    const parsed = parseOrThrow(UpdateLabelInputSchema, input);
    const label = requireLabel(id);
    if (parsed.version !== label.version) {
      throw new AppError(
        "version_conflict",
        `Expected label version ${label.version}, got ${parsed.version}`,
      );
    }
    if (parsed.name !== undefined) assertNameFree(parsed.name, id);
    const next: Label = {
      ...label,
      name: parsed.name ?? label.name,
      color: parsed.color ?? label.color,
      version: label.version + 1,
    };
    store.update((d) => ({ ...d, labels: d.labels.map((l) => (l.id === id ? next : l)) }));
    return structuredClone(next);
  }

  /**
   * Removes the label from every task, deleted ones too, then the label itself. History keeps the
   * label's name, as label changes are recorded by name.
   */
  function deleteLabel(id: string): void {
    requireLabel(id);
    store.update((d) => ({
      ...d,
      labels: d.labels.filter((l) => l.id !== id),
      tasks: d.tasks.map((task) =>
        task.labelIds.includes(id)
          ? { ...task, labelIds: task.labelIds.filter((labelId) => labelId !== id) }
          : task,
      ),
    }));
  }

  return { listLabels, createLabel, updateLabel, deleteLabel };
}
