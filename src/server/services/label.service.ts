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

import {
  deleteLabel as removeLabel,
  findLabel,
  insertLabel,
  listLabels as selectLabels,
  updateLabel as writeLabel,
} from "../data/queries/labels";
import { withWorkspaceTx } from "../data/tx";

import { isUniqueViolation, notFound, type ServiceContext } from "./context";

/** Workspace labels (LLD-backend 4.6): names are unique ignoring case. */

const LABEL_NAME_CONSTRAINT = "label_name_uq";

const exists = (name: string) =>
  new AppError("label_exists", `Label ${name} exists`, [{ path: "name", message: "label_exists" }]);

export async function listLabels(
  ctx: ServiceContext,
  options: { includeCounts?: boolean } = {},
): Promise<LabelListItem[]> {
  return withWorkspaceTx(ctx.pool, ctx.workspaceId, (db) =>
    selectLabels(db, ctx.workspaceId, options.includeCounts ?? false),
  );
}

export async function createLabel(ctx: ServiceContext, input: CreateLabelInput): Promise<Label> {
  const parsed = parseOrThrow(CreateLabelInputSchema, input);
  const label: Label = {
    id: ctx.newId(),
    name: parsed.name,
    color: parsed.color ?? DEFAULT_LABEL_COLOR,
    version: 1,
  };
  try {
    await withWorkspaceTx(ctx.pool, ctx.workspaceId, (db) =>
      insertLabel(db, ctx.workspaceId, label, ctx.now().toISOString()),
    );
  } catch (error) {
    if (isUniqueViolation(error, LABEL_NAME_CONSTRAINT)) throw exists(parsed.name);
    throw error;
  }
  return label;
}

/** Rename or recolour; rejected when based on an older version. */
export async function updateLabel(
  ctx: ServiceContext,
  id: string,
  input: UpdateLabelInput,
): Promise<Label> {
  const parsed = parseOrThrow(UpdateLabelInputSchema, input);
  try {
    return await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
      const label = await findLabel(db, ctx.workspaceId, id);
      if (!label) throw notFound(`label ${id}`);
      const conflict = () =>
        new AppError(
          "version_conflict",
          `Expected label version ${label.version}, got ${parsed.version}`,
        );
      if (parsed.version !== label.version) throw conflict();
      const next = await writeLabel(
        db,
        ctx.workspaceId,
        { ...label, name: parsed.name ?? label.name, color: parsed.color ?? label.color },
        parsed.version,
      );
      if (!next) throw conflict();
      return next;
    });
  } catch (error) {
    if (isUniqueViolation(error, LABEL_NAME_CONSTRAINT)) throw exists(parsed.name ?? "");
    throw error;
  }
}

/** Removes the label from every task, then the label itself. */
export async function deleteLabel(ctx: ServiceContext, id: string): Promise<void> {
  await withWorkspaceTx(ctx.pool, ctx.workspaceId, async (db) => {
    if (!(await findLabel(db, ctx.workspaceId, id))) throw notFound(`label ${id}`);
    await removeLabel(db, ctx.workspaceId, id);
  });
}
