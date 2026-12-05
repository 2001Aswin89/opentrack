import type { MessageKey } from "@/lib/i18n";
import { addDays, localIsoDate } from "@/shared/dates";
import { freshKeys } from "@/shared/domain/ordering";
import { buildDefaultStatuses } from "@/shared/domain/statuses";
import type { Priority } from "@/shared/schemas/task";

import { emptyDemoData, type DemoData, type StoredTask } from "./local-data";

/**
 * `?seed=large` (LLD-frontend 3.2): one project with many tasks, for checking that the list and
 * board stay usable at scale. Built directly as data (creating 5,000 tasks one by one through the
 * commands would be slow) and kept in memory only, never saved.
 */

export const LARGE_SAMPLE_TASK_COUNT = 5000;
export const LARGE_SAMPLE_PROJECT = { key: "BULK", name: "Large sample project" } as const;

const PRIORITY_CYCLE: Priority[] = [0, 1, 2, 3, 4];
const DUE_SPREAD_DAYS = 60;

export function largeSampleData(options: {
  count?: number;
  clock: () => Date;
  newId: () => string;
  translate: (key: MessageKey) => string;
}): DemoData {
  const count = options.count ?? LARGE_SAMPLE_TASK_COUNT;
  const now = options.clock().toISOString();
  const today = localIsoDate(options.clock());
  const projectId = options.newId();
  const statuses = buildDefaultStatuses({
    projectId,
    newId: options.newId,
    translate: options.translate,
  });

  // Spread tasks over the statuses, each column with its own evenly spaced position keys.
  const perStatus = statuses.map(
    (_, s) => Math.floor(count / statuses.length) + (s < count % statuses.length ? 1 : 0),
  );
  const keys = perStatus.map((n) => freshKeys(n));
  const tasks: StoredTask[] = [];
  for (let i = 0; i < count; i++) {
    const s = i % statuses.length;
    const status = statuses[s];
    const position = keys[s]?.[Math.floor(i / statuses.length)];
    if (!status || !position) continue;
    tasks.push({
      id: options.newId(),
      projectId,
      number: i + 1,
      title: `Sample task ${i + 1}`,
      description: "",
      statusId: status.id,
      priority: PRIORITY_CYCLE[i % PRIORITY_CYCLE.length] ?? 0,
      assigneeId: null,
      parentId: null,
      dueDate: i % 3 === 0 ? addDays(today, (i % DUE_SPREAD_DAYS) - DUE_SPREAD_DAYS / 2) : null,
      position,
      labelIds: [],
      textVersion: 1,
      createdAt: now,
      updatedAt: now,
      completedAt: status.category === "done" ? now : null,
      deletedAt: null,
    });
  }

  return {
    ...emptyDemoData(),
    projects: [
      {
        id: projectId,
        key: LARGE_SAMPLE_PROJECT.key,
        name: LARGE_SAMPLE_PROJECT.name,
        description: "",
        color: "teal",
        archivedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    statuses,
    tasks,
  };
}
