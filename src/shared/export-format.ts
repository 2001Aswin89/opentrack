/**
 * The export format (LLD-backend 4.8): one JSON document per workspace, versioned by
 * `schemaVersion`. Each section is one table's rows with the column names in camelCase and
 * without `workspace_id`, which the importing workspace supplies. Passwords and sessions are
 * never part of it. Shared by the server and the demo (S45); it imports nothing, so the command line
 * can load it under plain Node.
 */

export const EXPORT_SCHEMA_VERSION = 1;

export type ExportSection =
  "projects" | "statuses" | "labels" | "tasks" | "taskLabels" | "activity" | "comments";

export type TableSpec = {
  section: ExportSection;
  table: string;
  columns: readonly string[];
  /** The key the rows are read in, in batches; unique within a workspace. */
  key: readonly string[];
  /** Columns read with a cast, so their text survives as written (a `date` has no time zone). */
  asText?: readonly string[];
  /** Columns written as JSON. */
  json?: readonly string[];
};

/** In the order an import inserts them, so every reference points at a row already there. */
export const EXPORT_TABLES: readonly TableSpec[] = [
  {
    section: "projects",
    table: "project",
    columns: [
      "id",
      "key",
      "name",
      "description",
      "color",
      "next_task_number",
      "archived_at",
      "version",
      "created_by",
      "created_at",
      "updated_at",
    ],
    key: ["id"],
  },
  {
    section: "statuses",
    table: "status",
    columns: [
      "id",
      "project_id",
      "name",
      "category",
      "position",
      "version",
      "created_at",
      "updated_at",
    ],
    key: ["id"],
  },
  {
    section: "labels",
    table: "label",
    columns: ["id", "name", "color", "version", "created_at"],
    key: ["id"],
  },
  {
    section: "tasks",
    table: "task",
    columns: [
      "id",
      "project_id",
      "number",
      "title",
      "description",
      "status_id",
      "priority",
      "assignee_id",
      "parent_id",
      "due_date",
      // Added within schema version 1 (S53-05): an older export's tasks do not repeat.
      "repeat",
      "position",
      "text_version",
      "created_by",
      "created_at",
      "updated_at",
      "completed_at",
      "deleted_at",
    ],
    key: ["id"],
    asText: ["due_date"],
  },
  {
    section: "taskLabels",
    table: "task_label",
    columns: ["task_id", "label_id", "ordinal"],
    key: ["task_id", "label_id"],
  },
  {
    section: "activity",
    table: "activity",
    columns: ["id", "task_id", "actor_id", "type", "payload", "created_at"],
    key: ["id"],
    json: ["payload"],
  },
  {
    // Added within schema version 1: an older export simply has none.
    section: "comments",
    table: "comment",
    columns: ["id", "task_id", "author_id", "body", "created_at", "updated_at", "deleted_at"],
    key: ["id"],
  },
];

export type ExportCounts = Record<ExportSection, number>;

export type ExportedWorkspace = { id: string; name: string; slug: string; timezone: string };

export type ExportDocument = {
  schemaVersion: number;
  exportedAt: string;
  app: { version: string };
  workspace: ExportedWorkspace;
  /** People arrive with members (M2.5); until then this is empty. */
  members: unknown[];
} & Record<ExportSection, Record<string, unknown>[]>;

/** `next_task_number` as `nextTaskNumber`. */
export const camel = (column: string) =>
  column.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
