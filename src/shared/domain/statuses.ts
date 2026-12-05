import type { MessageKey } from "@/lib/i18n";

import type { Status, StatusCategory } from "../schemas/status";

import { freshKeys } from "./ordering";

/**
 * Statuses every new project starts with (DESIGN.md 3.6). Names are stored in the creator's
 * language, so the default names are message keys translated at creation time.
 */
export const DEFAULT_STATUSES = [
  { name: "status.backlog", category: "todo" },
  { name: "status.todo", category: "todo" },
  { name: "status.inProgress", category: "active" },
  { name: "status.done", category: "done" },
] as const satisfies readonly { name: MessageKey; category: StatusCategory }[];

export type DefaultStatusName = (typeof DEFAULT_STATUSES)[number]["name"];

export function buildDefaultStatuses(options: {
  projectId: string;
  newId: () => string;
  translate: (key: MessageKey) => string;
}): Status[] {
  const positions = freshKeys(DEFAULT_STATUSES.length);
  return DEFAULT_STATUSES.map((status, index) => ({
    id: options.newId(),
    projectId: options.projectId,
    name: options.translate(status.name),
    category: status.category,
    position: positions[index] ?? String(index),
    version: 1,
  }));
}
