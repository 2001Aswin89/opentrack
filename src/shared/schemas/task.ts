import * as z from "zod/mini";

import { REPEATS } from "../domain/repeat";

import { LabelSchema } from "./label";

/** Task contract shared by the UI, the API and the demo store (docs/LLD-backend.md 3.2, 6.1). */

export const TASK_TITLE_MAX_LENGTH = 500;
export const TASK_DESCRIPTION_MAX_LENGTH = 50_000;
export const MAX_LABELS_PER_TASK = 20;
export const TASK_SEARCH_MAX_LENGTH = 200;

/** How often a task comes back (S53); null when it does not repeat. */
export const RepeatSchema = z.nullable(z.enum(REPEATS));

/** 0 none, 1 low, 2 medium, 3 high, 4 urgent (DESIGN.md 3.6). */
export const PRIORITIES = [0, 1, 2, 3, 4] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PrioritySchema = z.int().check(z.minimum(0), z.maximum(4));

export const IsoDateSchema = z.iso.date();

const positiveInt = () => z.int().check(z.positive());
const countSchema = () => z.int().check(z.nonnegative());

export const TaskSchema = z.object({
  id: z.uuid(),
  key: z.string(), // "WEB-12", derived from the project key and number
  projectId: z.uuid(),
  number: positiveInt(),
  title: z.string().check(z.minLength(1), z.maxLength(TASK_TITLE_MAX_LENGTH)),
  description: z.string().check(z.maxLength(TASK_DESCRIPTION_MAX_LENGTH)),
  statusId: z.uuid(),
  priority: PrioritySchema,
  assigneeId: z.nullable(z.string()),
  parentId: z.nullable(z.uuid()),
  dueDate: z.nullable(IsoDateSchema),
  repeat: RepeatSchema,
  position: z.string().check(z.minLength(1)),
  labels: z.array(LabelSchema),
  subtaskCount: countSchema(),
  subtaskDoneCount: countSchema(),
  textVersion: positiveInt(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  completedAt: z.nullable(z.iso.datetime()),
});

export type Task = z.infer<typeof TaskSchema>;

const titleSchema = z.string().check(z.trim(), z.minLength(1), z.maxLength(TASK_TITLE_MAX_LENGTH));
const descriptionSchema = z.string().check(z.maxLength(TASK_DESCRIPTION_MAX_LENGTH));
const labelIdsSchema = z.array(z.uuid()).check(z.maxLength(MAX_LABELS_PER_TASK));

export const CreateTaskInputSchema = z.strictObject({
  projectId: z.uuid(),
  title: titleSchema,
  description: z._default(descriptionSchema, ""),
  statusId: z.optional(z.uuid()),
  priority: z._default(PrioritySchema, 0),
  assigneeId: z.optional(z.nullable(z.string())),
  parentId: z.optional(z.nullable(z.uuid())),
  dueDate: z.optional(z.nullable(IsoDateSchema)),
  repeat: z.optional(RepeatSchema),
  labelIds: z._default(labelIdsSchema, []),
});

export type CreateTaskInput = z.input<typeof CreateTaskInputSchema>;

/** Only title and description are optimistically locked, through textVersion (HLD section 6). */
export const UpdateTaskInputSchema = z
  .strictObject({
    title: z.optional(titleSchema),
    description: z.optional(descriptionSchema),
    statusId: z.optional(z.uuid()),
    priority: z.optional(PrioritySchema),
    assigneeId: z.optional(z.nullable(z.string())),
    dueDate: z.optional(z.nullable(IsoDateSchema)),
    repeat: z.optional(RepeatSchema),
    labelIds: z.optional(labelIdsSchema),
    textVersion: z.optional(positiveInt()),
  })
  .check(
    z.refine(
      (input) =>
        (input.title === undefined && input.description === undefined) ||
        input.textVersion !== undefined,
      {
        error: "textVersion is required when editing title or description",
        path: ["textVersion"],
      },
    ),
  );

export type UpdateTaskInput = z.input<typeof UpdateTaskInputSchema>;

/** Place the task between afterId (above it) and beforeId (below it) in statusId. */
export const MoveTaskInputSchema = z.strictObject({
  statusId: z.uuid(),
  afterId: z.optional(z.nullable(z.uuid())),
  beforeId: z.optional(z.nullable(z.uuid())),
});

export type MoveTaskInput = z.input<typeof MoveTaskInputSchema>;

export const TASK_SORTS = ["board", "updated", "due", "created", "priority"] as const;
export type TaskSort = (typeof TASK_SORTS)[number];
export const DUE_FILTERS = ["overdue", "today", "week", "none"] as const;
export type DueFilter = (typeof DUE_FILTERS)[number];

export const TaskFilterSchema = z.object({
  projectId: z.uuid(),
  statusId: z.optional(z.uuid()),
  /** Any of these statuses: the list's status filter when it is not grouped by status. */
  statusIds: z.optional(z.array(z.uuid())),
  priority: z.optional(z.array(PrioritySchema)),
  labelId: z.optional(z.array(z.uuid())),
  /** A user id, "me" or "none". */
  assigneeId: z.optional(z.string()),
  q: z.optional(z.string().check(z.trim(), z.maxLength(TASK_SEARCH_MAX_LENGTH))),
  due: z.optional(z.enum(DUE_FILTERS)),
  /** The viewer's local date, so "overdue" never depends on the server's time zone. */
  today: z.optional(IsoDateSchema),
  /** A parent task id, or "none" for top-level tasks only (the default). */
  parentId: z.optional(z.union([z.uuid(), z.literal("none")])),
  sort: z.optional(z.enum(TASK_SORTS)),
  dir: z.optional(z.enum(["asc", "desc"])),
});

export type TaskFilter = z.infer<typeof TaskFilterSchema>;

/** The furthest ahead Upcoming looks, in days, and the most tasks it lists (TEST-PLAN S50). */
export const UPCOMING_MAX_DAYS = 30;
/** The days Upcoming shows: today and the next 7, unless another range is chosen (S55-02). */
export const UPCOMING_DEFAULT_DAYS = 7;
export const UPCOMING_RANGES = [7, 14, 30] as const;
export const UPCOMING_LIMIT = 200;

/**
 * Upcoming (S50-01): open tasks due on or before `today` plus `days`, overdue ones included, from
 * every active project. `today` is the viewer's local date, as in TaskFilter.
 */
export const UpcomingQuerySchema = z.object({
  today: IsoDateSchema,
  days: z.int().check(z.minimum(0), z.maximum(UPCOMING_MAX_DAYS)),
});

export type UpcomingQuery = z.infer<typeof UpcomingQuerySchema>;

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
