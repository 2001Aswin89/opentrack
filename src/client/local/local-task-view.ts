import { taskKey } from "@/shared/domain/tasks";
import type { Task } from "@/shared/schemas/task";

import type { DemoData, StoredTask } from "./local-data";

/**
 * Turns stored tasks into the Task contract: adds the key, embedded labels and subtask counts,
 * as the server's queries do with joins. Builds its lookups once, so mapping a page of tasks
 * stays linear.
 */
export function createTaskView(data: DemoData): (stored: StoredTask) => Task {
  const projectKeys = new Map(data.projects.map((p) => [p.id, p.key]));
  const labels = new Map(data.labels.map((l) => [l.id, l]));
  const doneStatuses = new Set(data.statuses.filter((s) => s.category === "done").map((s) => s.id));

  const subtasks = new Map<string, { total: number; done: number }>();
  for (const task of data.tasks) {
    if (task.parentId === null || task.deletedAt !== null) continue;
    const counts = subtasks.get(task.parentId) ?? { total: 0, done: 0 };
    counts.total += 1;
    if (doneStatuses.has(task.statusId)) counts.done += 1;
    subtasks.set(task.parentId, counts);
  }

  return (stored) => ({
    id: stored.id,
    key: taskKey(projectKeys.get(stored.projectId) ?? "", stored.number),
    projectId: stored.projectId,
    number: stored.number,
    title: stored.title,
    description: stored.description,
    statusId: stored.statusId,
    priority: stored.priority,
    assigneeId: stored.assigneeId,
    parentId: stored.parentId,
    dueDate: stored.dueDate,
    repeat: stored.repeat ?? null,
    position: stored.position,
    labels: stored.labelIds.flatMap((id) => {
      const label = labels.get(id);
      return label ? [{ ...label }] : [];
    }),
    subtaskCount: subtasks.get(stored.id)?.total ?? 0,
    subtaskDoneCount: subtasks.get(stored.id)?.done ?? 0,
    textVersion: stored.textVersion,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    completedAt: stored.completedAt,
  });
}
