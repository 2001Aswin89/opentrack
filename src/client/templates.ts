import type { MessageKey } from "@/lib/i18n";
import { DEFAULT_STATUSES } from "@/shared/domain/statuses";
import type { CreateProjectInput, Project } from "@/shared/schemas/project";
import type { ProjectTemplate } from "@/shared/templates";

import type { Repositories } from "./repositories";

/**
 * Creates a project from a template with the normal repository calls: create the project, add the
 * template's statuses in place, then create its tasks. A bulk endpoint can replace the loop later
 * (docs/LLD-frontend.md 4.2).
 */
export async function createProjectFromTemplate(
  repositories: Pick<Repositories, "projects" | "statuses" | "tasks">,
  template: ProjectTemplate,
  input: CreateProjectInput,
  translate: (key: MessageKey) => string,
): Promise<Project> {
  const project = await repositories.projects.create(input);
  const { statuses } = await repositories.projects.get(project.id);

  // Default statuses come back in the order of DEFAULT_STATUSES.
  const statusIds = new Map<MessageKey, string>();
  DEFAULT_STATUSES.forEach((status, i) => {
    const id = statuses[i]?.id;
    if (id) statusIds.set(status.name, id);
  });

  for (const status of template.statuses) {
    const created = await repositories.statuses.create(project.id, {
      name: translate(status.name),
      category: status.category,
    });
    await repositories.statuses.reorder(created.id, { beforeId: statusIds.get(status.before) });
    statusIds.set(status.name, created.id);
  }

  for (const task of template.tasks) {
    await repositories.tasks.create({
      projectId: project.id,
      title: translate(task.title),
      statusId: statusIds.get(task.status),
      priority: task.priority,
    });
  }
  return project;
}
