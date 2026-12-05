import type { MessageKey } from "@/lib/i18n";

import type { StatusCategory } from "../schemas/status";
import type { Priority } from "../schemas/task";

/**
 * Project templates (docs/LLD-frontend.md 4.2), as data. Text is message keys, translated when
 * the project is created (like the default statuses), so a template appears in the creator's
 * language. Templates are applied through the normal repository calls (src/client/templates.ts),
 * so they work the same in the demo and on the server.
 */

export type TemplateStatus = {
  name: MessageKey;
  category: StatusCategory;
  /** Placed before this status (a default status name or another template status). */
  before: MessageKey;
};

export type TemplateTask = {
  title: MessageKey;
  /** A default status name or one of the template's statuses. */
  status: MessageKey;
  priority?: Priority;
};

export type ProjectTemplate = {
  id: string;
  name: MessageKey;
  description: MessageKey;
  statuses: TemplateStatus[];
  tasks: TemplateTask[];
};

const HIGH: Priority = 3;
const MEDIUM: Priority = 2;

const clientProject: ProjectTemplate = {
  id: "client-project",
  name: "template.client.name",
  description: "template.client.description",
  statuses: [{ name: "template.client.waiting", category: "active", before: "status.done" }],
  tasks: [
    { title: "template.client.proposal", status: "status.todo", priority: HIGH },
    { title: "template.client.scope", status: "status.todo" },
    { title: "template.client.content", status: "status.backlog" },
    { title: "template.client.draft", status: "status.backlog" },
    { title: "template.client.feedback", status: "template.client.waiting" },
    { title: "template.client.finalChanges", status: "status.backlog" },
    { title: "template.client.invoice", status: "status.backlog", priority: MEDIUM },
    { title: "template.client.testimonial", status: "status.backlog" },
  ],
};

const personalTodos: ProjectTemplate = {
  id: "personal-todos",
  name: "template.personal.name",
  description: "template.personal.description",
  statuses: [],
  tasks: [
    { title: "template.personal.planWeek", status: "status.todo" },
    { title: "template.personal.payBill", status: "status.todo", priority: HIGH },
    { title: "template.personal.backup", status: "status.backlog" },
    { title: "template.personal.renewDomain", status: "status.backlog" },
  ],
};

export const PROJECT_TEMPLATES: readonly ProjectTemplate[] = [clientProject, personalTodos];
