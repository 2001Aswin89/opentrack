import { z } from "@/shared/zod";

import { LabelSchema } from "./label";

/** Task contract shared by the UI, the API and the demo store (docs/LLD-backend.md 3.2, 6.1). */

export const TASK_TITLE_MAX_LENGTH = 500;
export const TASK_DESCRIPTION_MAX_LENGTH = 50_000;
export const MAX_LABELS_PER_TASK = 20;
export const TASK_SEARCH_MAX_LENGTH = 200;

/** 0 none, 1 low, 2 medium, 3 high, 4 urgent (DESIGN.md 3.6). */
export const PRIORITIES = [0, 1, 2, 3, 4] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PrioritySchema = z.number().int().min(0).max(4);

export const IsoDateSchema = z.iso.date();

export const TaskSchema = z.object({
  id: z.uuid(),
  key: z.string(), // "WEB-12", derived from the project key and number
  projectId: z.uuid(),
  number: z.number().int().positive(),
  title: z.string().min(1).max(TASK_TITLE_MAX_LENGTH),
  description: z.string().max(TASK_DESCRIPTION_MAX_LENGTH),
  statusId: z.uuid(),
  priority: PrioritySchema,
  assigneeId: z.string().nullable(),
  parentId: z.uuid().nullable(),
  dueDate: IsoDateSchema.nullable(),
  position: z.string().min(1),
  labels: z.array(LabelSchema),
  subtaskCount: z.number().int().nonnegative(),
  subtaskDoneCount: z.number().int().nonnegative(),
  textVersion: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().nullable(),
});

export type Task = z.infer<typeof TaskSchema>;

const titleSchema = z.string().trim().min(1).max(TASK_TITLE_MAX_LENGTH);
const descriptionSchema = z.string().max(TASK_DESCRIPTION_MAX_LENGTH);
const labelIdsSchema = z.array(z.uuid()).max(MAX_LABELS_PER_TASK);

export const CreateTaskInputSchema = z
  .object({
    projectId: z.uuid(),
    title: titleSchema,
    description: descriptionSchema.default(""),
    statusId: z.uuid().optional(),
    priority: PrioritySchema.default(0),
    assigneeId: z.string().nullable().optional(),
    parentId: z.uuid().nullable().optional(),
    dueDate: IsoDateSchema.nullable().optional(),
    labelIds: labelIdsSchema.default([]),
  })
  .strict();

export type CreateTaskInput = z.input<typeof CreateTaskInputSchema>;

/** Only title and description are optimistically locked, through textVersion (HLD section 6). */
export const UpdateTaskInputSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    statusId: z.uuid().optional(),
    priority: PrioritySchema.optional(),
    assigneeId: z.string().nullable().optional(),
    dueDate: IsoDateSchema.nullable().optional(),
    labelIds: labelIdsSchema.optional(),
    textVersion: z.number().int().positive().optional(),
  })
  .strict()
  .refine(
    (input) =>
      (input.title === undefined && input.description === undefined) ||
      input.textVersion !== undefined,
    { message: "textVersion is required when editing title or description", path: ["textVersion"] },
  );

export type UpdateTaskInput = z.input<typeof UpdateTaskInputSchema>;

/** Place the task between afterId (above it) and beforeId (below it) in statusId. */
export const MoveTaskInputSchema = z
  .object({
    statusId: z.uuid(),
    afterId: z.uuid().nullable().optional(),
    beforeId: z.uuid().nullable().optional(),
  })
  .strict();

export type MoveTaskInput = z.input<typeof MoveTaskInputSchema>;

export const TASK_SORTS = ["board", "updated", "due", "created", "priority"] as const;
export type TaskSort = (typeof TASK_SORTS)[number];
export const DUE_FILTERS = ["overdue", "today", "week", "none"] as const;
export type DueFilter = (typeof DUE_FILTERS)[number];

export const TaskFilterSchema = z.object({
  projectId: z.uuid(),
  statusId: z.uuid().optional(),
  /** Any of these statuses: the list's status filter when it is not grouped by status. */
  statusIds: z.array(z.uuid()).optional(),
  priority: z.array(PrioritySchema).optional(),
  labelId: z.array(z.uuid()).optional(),
  /** A user id, "me" or "none". */
  assigneeId: z.string().optional(),
  q: z.string().trim().max(TASK_SEARCH_MAX_LENGTH).optional(),
  due: z.enum(DUE_FILTERS).optional(),
  /** The viewer's local date, so "overdue" never depends on the server's time zone. */
  today: IsoDateSchema.optional(),
  /** A parent task id, or "none" for top-level tasks only (the default). */
  parentId: z.union([z.uuid(), z.literal("none")]).optional(),
  sort: z.enum(TASK_SORTS).optional(),
  dir: z.enum(["asc", "desc"]).optional(),
});

export type TaskFilter = z.infer<typeof TaskFilterSchema>;

/** What tasks can be counted by: the list's groups (LLD-frontend 4.3). */
export const TASK_COUNT_GROUPS = ["status", "priority"] as const;
export type TaskCountGroup = (typeof TASK_COUNT_GROUPS)[number];
/** Matching tasks per status id, or per priority ("0" to "4"); groups with none are left out. */
export type TaskCounts = Record<string, number>;

export type BoardColumn = {
  statusId: string;
  count: number;
  tasks: Task[];
  nextCursor: string | null;
};

export type Board = { columns: BoardColumn[] };
