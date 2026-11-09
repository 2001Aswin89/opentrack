import type { MaintenanceSettings } from "../config/maintenance.ts";
import { columnTasks, lockColumns, setTaskPositions } from "../data/queries/columns.ts";
import {
  columnsWithLongKeys,
  pruneActivity,
  purgeDeletedTasks,
  purgeEndedSessions,
} from "../data/queries/maintenance.ts";
import type { Db } from "../data/tx";
import { freshKeys } from "../../shared/domain/ordering.ts";

/**
 * The maintenance tasks (LLD-backend 8). Each does one batch of work per call and says whether
 * more is waiting, so the runner can repeat it within its time budget. They run in the runner's
 * transaction, and this file imports no path aliases (the command line runs it under plain Node).
 */

export const TASK_NAMES = [
  "purge-deleted",
  "activity-retention",
  "renormalise",
  "sessions",
] as const;
export type TaskName = (typeof TASK_NAMES)[number];

export type BatchResult = { handled: number; more: boolean };

export type MaintenanceTask = {
  name: TaskName;
  runBatch(db: Db, now: Date, settings: MaintenanceSettings): Promise<BatchResult>;
};

const DAY_MS = 86_400_000;
const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);
const batchOf = (handled: number, size: number): BatchResult => ({
  handled,
  more: handled >= size,
});

const purgeDeleted: MaintenanceTask = {
  name: "purge-deleted",
  async runBatch(db, now, settings) {
    const before = daysBefore(now, settings.softDeleteRetentionDays);
    return batchOf(await purgeDeletedTasks(db, before, settings.batchSize), settings.batchSize);
  },
};

const activityRetention: MaintenanceTask = {
  name: "activity-retention",
  async runBatch(db, now, settings) {
    if (settings.activityRetentionDays === 0) return { handled: 0, more: false };
    const before = daysBefore(now, settings.activityRetentionDays);
    return batchOf(await pruneActivity(db, before, settings.batchSize), settings.batchSize);
  },
};

/** Gives a column's tasks short, evenly spaced keys again, keeping their order. */
const renormalise: MaintenanceTask = {
  name: "renormalise",
  async runBatch(db, _now, settings) {
    // Columns are few and each one is a whole column's work, so a batch is a small number.
    const limit = Math.max(1, Math.floor(settings.batchSize / 25));
    const due = await columnsWithLongKeys(db, settings.longKeyLength, limit);
    for (const { workspaceId, statusId } of due) {
      // Moves lock the column too, so no task is placed among the old keys while they change.
      await lockColumns(db, workspaceId, [statusId]);
      const tasks = await columnTasks(db, workspaceId, statusId);
      const keys = freshKeys(tasks.length);
      const changed = new Map<string, string>();
      tasks.forEach((task, index) => {
        const key = keys[index];
        if (key !== undefined && key !== task.position) changed.set(task.id, key);
      });
      await setTaskPositions(db, workspaceId, changed);
    }
    return { handled: due.length, more: due.length >= limit };
  },
};

/** Sessions that ended (30 days unused, LLD-backend 8): their rows are no use to anyone. */
const sessions: MaintenanceTask = {
  name: "sessions",
  async runBatch(db, now, settings) {
    return batchOf(await purgeEndedSessions(db, now, settings.batchSize), settings.batchSize);
  },
};

export const MAINTENANCE_TASKS: readonly MaintenanceTask[] = [
  purgeDeleted,
  activityRetention,
  renormalise,
  sessions,
];

export function isTaskName(value: string): value is TaskName {
  return (TASK_NAMES as readonly string[]).includes(value);
}
