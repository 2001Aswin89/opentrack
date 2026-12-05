import type { MessageKey } from "@/lib/i18n";
import { buildDefaultStatuses } from "@/shared/domain/statuses";
import type { Activity } from "@/shared/schemas/activity";
import type { Comment } from "@/shared/schemas/comment";
import type { Label } from "@/shared/schemas/label";
import type { Project } from "@/shared/schemas/project";
import type { Status } from "@/shared/schemas/status";
import type { Task } from "@/shared/schemas/task";

/**
 * The shape of the demo data in browser storage. Derived fields (task key, embedded labels,
 * subtask counts) are computed when reading, like the server's queries do.
 */

export const DEMO_SCHEMA_VERSION = 3;

/** The demo has no accounts; its single user has this fixed id (docs/LLD-frontend.md 2). */
export const DEMO_USER_ID = "00000000-0000-7000-8000-000000000001";

export type StoredTask = Omit<
  Task,
  "key" | "labels" | "subtaskCount" | "subtaskDoneCount" | "repeat"
> & {
  labelIds: string[];
  deletedAt: string | null;
  /** Absent in data saved before repeating tasks (S53); absent means it does not repeat. */
  repeat?: Task["repeat"];
};

export type DemoData = {
  schemaVersion: typeof DEMO_SCHEMA_VERSION;
  projects: Project[];
  statuses: Status[];
  tasks: StoredTask[];
  labels: Label[];
  activity: Activity[];
  comments: Comment[];
};

export function emptyDemoData(): DemoData {
  return {
    schemaVersion: DEMO_SCHEMA_VERSION,
    projects: [],
    statuses: [],
    tasks: [],
    labels: [],
    activity: [],
    comments: [],
  };
}

export type UpgradeDeps = {
  newId: () => string;
  translate: (key: MessageKey) => string;
};

const isArray = (value: unknown): value is unknown[] => Array.isArray(value);

/**
 * Brings stored data from any earlier schema version up to the current one, or returns null when
 * it cannot be read (the caller then starts fresh). Data is never silently dropped on upgrade.
 */
export function upgradeDemoData(raw: unknown, deps: UpgradeDeps): DemoData | null {
  if (typeof raw !== "object" || raw === null) return null;
  const data = raw as Record<string, unknown>;

  if (data.schemaVersion === 1 && isArray(data.projects)) {
    const projects = data.projects as Project[];
    return {
      ...emptyDemoData(),
      projects,
      statuses: projects.flatMap((project) =>
        buildDefaultStatuses({ projectId: project.id, ...deps }),
      ),
    };
  }

  const hasVersion2Shape =
    isArray(data.projects) &&
    isArray(data.statuses) &&
    isArray(data.tasks) &&
    isArray(data.labels) &&
    isArray(data.activity);

  // Version 3 added comments; everything else is as it was.
  if (data.schemaVersion === 2 && hasVersion2Shape) {
    return {
      ...(data as Omit<DemoData, "schemaVersion" | "comments">),
      schemaVersion: DEMO_SCHEMA_VERSION,
      comments: [],
    };
  }

  if (data.schemaVersion === DEMO_SCHEMA_VERSION && hasVersion2Shape && isArray(data.comments)) {
    return data as DemoData;
  }

  return null;
}
