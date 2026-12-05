import { keyAfter, placeAmong } from "@/shared/domain/ordering";
import { AppError } from "@/shared/errors";
import {
  CreateStatusInputSchema,
  MAX_STATUSES_PER_PROJECT,
  ReorderStatusInputSchema,
  type CreateStatusInput,
  type ReorderStatusInput,
  type Status,
} from "@/shared/schemas/status";
import { parseOrThrow } from "@/shared/validation";

import { invalid, notFound, type CommandContext } from "./context";

/** Adding and ordering statuses (LLD-backend 4.5). Renaming and deleting arrive in M2.5. */
export function createStatusCommands(ctx: CommandContext) {
  const { data, store, newId, statusesOf } = ctx;

  function requireStatusById(id: string): Status {
    const status = data().statuses.find((s) => s.id === id);
    if (!status) throw notFound(`status ${id}`);
    return status;
  }

  /** Appended to the project's statuses; names are unique within a project. */
  function createStatus(projectId: string, input: CreateStatusInput): Status {
    const parsed = parseOrThrow(CreateStatusInputSchema, input);
    const project = ctx.requireWritableProject(projectId);
    const existing = statusesOf(project.id);
    if (existing.length >= MAX_STATUSES_PER_PROJECT) throw invalid("statuses", "too_many");
    if (existing.some((s) => s.name === parsed.name)) {
      throw new AppError("status_name_taken", `Status ${parsed.name} exists`, [
        { path: "name", message: "status_name_taken" },
      ]);
    }
    const status: Status = {
      id: newId(),
      projectId: project.id,
      name: parsed.name,
      category: parsed.category,
      position: keyAfter(existing.at(-1)?.position ?? null),
      version: 1,
    };
    store.update((d) => ({ ...d, statuses: [...d.statuses, status] }));
    return structuredClone(status);
  }

  function reorderStatus(id: string, input: ReorderStatusInput): Status[] {
    const parsed = parseOrThrow(ReorderStatusInputSchema, input);
    const status = requireStatusById(id);
    ctx.requireWritableProject(status.projectId);
    const siblings = statusesOf(status.projectId).filter((s) => s.id !== id);
    const { position, renumbered } = placeAmong(siblings, parsed);
    store.update((d) => ({
      ...d,
      statuses: d.statuses.map((s) => {
        if (s.id === id) return { ...s, position, version: s.version + 1 };
        const key = renumbered.get(s.id);
        return key === undefined ? s : { ...s, position: key, version: s.version + 1 };
      }),
    }));
    return structuredClone(statusesOf(status.projectId));
  }

  return { createStatus, reorderStatus };
}
