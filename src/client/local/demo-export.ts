import {
  camel,
  EXPORT_SCHEMA_VERSION,
  EXPORT_TABLES,
  type ExportDocument,
  type ExportedWorkspace,
  type ExportSection,
} from "@/shared/export-format";

import { DEMO_USER_ID, type DemoData } from "./local-data";

/**
 * The demo's data as an export (TEST-PLAN S45-01): the same versioned document the server writes
 * (LLD-backend 4.8), so `workspace:import` loads what someone tried in the demo into their own
 * OpenTrack. Every row carries every column the format lists; the few the browser does not keep
 * (who created a project or task, when a status or label was created) are filled in plainly.
 *
 * The workspace's name is left out on purpose: importing sets the receiving workspace's name from
 * the export, and "Demo workspace" should not replace the name of a real one.
 */
export type DemoExport = Omit<ExportDocument, "workspace"> & {
  workspace: Omit<ExportedWorkspace, "name">;
};

export type DemoExportContext = {
  /** When the export is made (ISO date-time); also the creation time of labels. */
  now: string;
  appVersion: string;
  workspaceId: string;
  timezone: string;
};

type Row = Record<string, unknown>;

/** Only the format's columns, in its names, so nothing the browser keeps for itself leaks out. */
function pick(section: ExportSection, rows: Row[]): Row[] {
  const spec = EXPORT_TABLES.find((table) => table.section === section);
  if (!spec) return [];
  const columns = spec.columns.map(camel);
  return rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]])));
}

export function buildDemoExport(data: DemoData, context: DemoExportContext): DemoExport {
  const highest = new Map<string, number>();
  for (const task of data.tasks) {
    highest.set(task.projectId, Math.max(highest.get(task.projectId) ?? 0, task.number));
  }
  const projectsById = new Map(data.projects.map((project) => [project.id, project]));

  const sections: Record<ExportSection, Row[]> = {
    projects: data.projects.map((project) => ({
      ...project,
      nextTaskNumber: (highest.get(project.id) ?? 0) + 1,
      createdBy: DEMO_USER_ID,
    })),
    statuses: data.statuses.map((status) => {
      // A project's statuses arrive with it; the browser does not date them separately.
      const project = projectsById.get(status.projectId);
      return {
        ...status,
        createdAt: project?.createdAt ?? context.now,
        updatedAt: project?.updatedAt ?? context.now,
      };
    }),
    labels: data.labels.map((label) => ({ ...label, createdAt: context.now })),
    // Data saved before repeating tasks has no repeat: it does not repeat (S53).
    tasks: data.tasks.map((task) => ({
      ...task,
      repeat: task.repeat ?? null,
      createdBy: DEMO_USER_ID,
    })),
    taskLabels: data.tasks.flatMap((task) =>
      task.labelIds.map((labelId, ordinal) => ({ taskId: task.id, labelId, ordinal })),
    ),
    activity: data.activity.map((entry) => ({ ...entry, type: entry.payload.type })),
    comments: data.comments,
  };

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: context.now,
    app: { version: context.appVersion },
    workspace: { id: context.workspaceId, slug: "demo", timezone: context.timezone },
    members: [],
    ...(Object.fromEntries(
      Object.entries(sections).map(([section, rows]) => [
        section,
        pick(section as ExportSection, rows),
      ]),
    ) as Record<ExportSection, Row[]>),
  };
}
