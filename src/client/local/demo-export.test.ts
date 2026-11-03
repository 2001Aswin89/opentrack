import { describe, expect, it } from "vitest";

import { camel, EXPORT_SCHEMA_VERSION, EXPORT_TABLES } from "@/shared/export-format";

import { buildDemoExport } from "./demo-export";
import { DEMO_USER_ID } from "./local-data";
import { setupLocal } from "./testing";

/** The demo's data as an export (docs/TEST-PLAN.md S45-01). */

const context = {
  now: "2026-11-04T09:00:00.000Z",
  appVersion: "0.0.0",
  workspaceId: "20000000-0000-7000-8000-000000000001",
  timezone: "Asia/Kolkata",
};

async function sampleExport() {
  const local = setupLocal({ seed: "sample" });
  const tasks = local.store.read().tasks;
  const labelled = tasks.find((task) => task.labelIds.length > 1);
  const other = tasks.find((task) => task.id !== labelled?.id && task.parentId === null);
  if (!labelled || !other) throw new Error("The sample data has these tasks.");
  await local.comments.create(labelled.id, { body: "Printed **two** proofs." });
  await local.tasks.remove(other.id);
  return { data: local.store.read(), withLabels: labelled, deleted: other };
}

describe("S45-01 the demo's data becomes a server export", () => {
  it("has the format's version, every section and every column in every row", async () => {
    const { data } = await sampleExport();
    const document = buildDemoExport(data, context);
    expect(document.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(document.workspace).toEqual({
      id: context.workspaceId,
      slug: "demo",
      timezone: "Asia/Kolkata",
    });
    expect(document.workspace).not.toHaveProperty("name");
    for (const spec of EXPORT_TABLES) {
      const rows = document[spec.section];
      expect(rows.length, spec.section).toBeGreaterThan(0);
      const columns = spec.columns.map(camel).sort();
      for (const row of rows) {
        expect(Object.keys(row).sort(), spec.section).toEqual(columns);
        const missing = columns.filter((column) => row[column] === undefined);
        expect(missing, spec.section).toEqual([]);
      }
    }
  });

  it("keeps tasks, subtasks, deleted tasks, label order, history and comments", async () => {
    const { data, withLabels, deleted } = await sampleExport();
    const document = buildDemoExport(data, context);
    expect(document.tasks).toHaveLength(data.tasks.length);
    expect(document.tasks.some((task) => task.parentId !== null)).toBe(true);
    expect(document.tasks.find((task) => task.id === deleted.id)?.deletedAt).toEqual(
      expect.any(String),
    );
    expect(
      document.taskLabels
        .filter((row) => row.taskId === withLabels.id)
        .map((row) => [row.labelId, row.ordinal]),
    ).toEqual(withLabels.labelIds.map((labelId, ordinal) => [labelId, ordinal]));
    expect(document.activity.length).toBe(data.activity.length);
    for (const entry of document.activity) {
      expect(entry.type).toBe((entry.payload as { type: string }).type);
    }
    expect(document.comments).toEqual([
      expect.objectContaining({ taskId: withLabels.id, body: "Printed **two** proofs." }),
    ]);
  });

  it("continues each project's numbering after its highest task", async () => {
    const { data } = await sampleExport();
    const document = buildDemoExport(data, context);
    for (const project of document.projects) {
      const numbers = data.tasks
        .filter((task) => task.projectId === project.id)
        .map((task) => task.number);
      expect(project.nextTaskNumber).toBe(Math.max(0, ...numbers) + 1);
      expect(project.createdBy).toBe(DEMO_USER_ID);
    }
  });
});
