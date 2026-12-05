import type { MaintenanceSettings } from "../config/maintenance.ts";
import { takeMaintenanceLock } from "../data/queries/maintenance.ts";
import { withTx } from "../data/tx.ts";
import type { Pool } from "../data/client";

import { MAINTENANCE_TASKS, type TaskName } from "./tasks.ts";

/**
 * One maintenance run (LLD-backend 8). It opens a transaction and takes the instance-wide lock
 * for it; when another replica holds the lock this run does nothing. The lock goes with the
 * transaction, so it works behind PgBouncer. Each task repeats its batches until nothing is left
 * or the time budget is used up; the next run carries on. This file imports no path aliases (the
 * command line runs it under plain Node).
 */

export type MaintenanceCounts = Partial<Record<TaskName, number>>;
export type MaintenanceResult = { ran: false } | { ran: true; counts: MaintenanceCounts };

export type MaintenanceRun = {
  pool: Pool;
  settings: MaintenanceSettings;
  now: () => Date;
  /** Only this task, instead of all of them. */
  only?: TaskName;
  /** Milliseconds on a clock that moves while the run works; for the time budget. */
  clock?: () => number;
};

export async function runMaintenance(run: MaintenanceRun): Promise<MaintenanceResult> {
  const clock = run.clock ?? Date.now;
  const { settings } = run;
  const tasks = MAINTENANCE_TASKS.filter(
    (task) => run.only === undefined || task.name === run.only,
  );

  return withTx(run.pool, async (db) => {
    if (!(await takeMaintenanceLock(db))) return { ran: false };
    const deadline = clock() + settings.budgetMs;
    const counts: MaintenanceCounts = {};
    for (const task of tasks) {
      counts[task.name] = 0;
      let more = true;
      while (more && clock() < deadline) {
        const batch = await task.runBatch(db, run.now(), settings);
        counts[task.name] = (counts[task.name] ?? 0) + batch.handled;
        more = batch.more;
      }
    }
    return { ran: true, counts };
  });
}

/** One line for the log, or for the command line's output. */
export function describeRun(result: MaintenanceResult): string {
  if (!result.ran) return "Maintenance skipped: another runner is working.";
  const parts = Object.entries(result.counts).map(([name, count]) => `${name} ${count}`);
  return `Maintenance done: ${parts.join(", ")}.`;
}
