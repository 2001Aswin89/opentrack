import { addDays } from "@/shared/dates";
import { DEFAULT_STATUSES } from "@/shared/domain/statuses";

import type { LocalCommands } from "./local-commands";
import type { SampleData, SampleTask } from "./sample-data";

/**
 * Creates sample data through the same commands the UI uses, so it follows every rule (keys,
 * default statuses, ordering, completion dates, activity).
 */
export function seedSampleData(
  commands: LocalCommands,
  sample: SampleData,
  options: { today: string; currentUserId: string },
): void {
  const labelIds = new Map(
    sample.labels.map((label) => [label.name, commands.createLabel(label).id]),
  );

  for (const sampleProject of sample.projects) {
    const { id: projectId } = commands.createProject({
      name: sampleProject.name,
      key: sampleProject.key,
      description: sampleProject.description,
    });
    // Statuses come back in the order of DEFAULT_STATUSES; their names are translated.
    const { statuses } = commands.getProject(projectId);
    const statusId = (name: SampleTask["status"]) =>
      statuses[DEFAULT_STATUSES.findIndex((status) => status.name === name)]?.id;

    const create = (task: SampleTask, parentId: string | null) =>
      commands.createTask({
        projectId,
        parentId,
        title: task.title,
        description: task.description,
        statusId: statusId(task.status),
        priority: task.priority,
        dueDate: task.dueInDays === undefined ? null : addDays(options.today, task.dueInDays),
        labelIds: (task.labels ?? []).flatMap((name) => labelIds.get(name) ?? []),
        assigneeId: task.mine ? options.currentUserId : null,
      });

    for (const task of sampleProject.tasks) {
      const parent = create(task, null);
      for (const subtask of task.subtasks ?? []) create(subtask, parent.id);
    }
  }
}
