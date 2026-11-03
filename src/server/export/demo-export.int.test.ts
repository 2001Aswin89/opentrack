import { afterAll, describe, expect, it } from "vitest";

import { buildDemoExport } from "@/client/local/demo-export";
import { setupLocal } from "@/client/local/testing";

import { addWorkspace, testPool } from "../data/testing/database";

import { exportWorkspace } from "./export";
import type { ExportDocument } from "./format";
import { importWorkspace } from "./import";

/** The demo's export loads into a server (docs/TEST-PLAN.md S45-02). */

const pool = testPool(4);
afterAll(() => pool.end());

async function exported(workspaceId: string): Promise<ExportDocument> {
  let text = "";
  for await (const chunk of exportWorkspace({
    pool,
    workspaceId,
    now: () => new Date("2026-11-04T09:00:00Z"),
    appVersion: "0.1.0",
  })) {
    text += chunk;
  }
  return JSON.parse(text) as ExportDocument;
}

/** The parts that must survive, in a stable order. */
function essentials(document: Record<string, unknown>) {
  const rows = (section: string) =>
    [...((document[section] as Record<string, unknown>[]) ?? [])].sort((a, b) =>
      String(a.id).localeCompare(String(b.id)),
    );
  const only = (section: string, fields: string[]) =>
    rows(section).map((row) => Object.fromEntries(fields.map((field) => [field, row[field]])));
  return {
    projects: only("projects", ["id", "key", "name", "color", "nextTaskNumber", "archivedAt"]),
    statuses: only("statuses", ["id", "projectId", "name", "category", "position"]),
    labels: only("labels", ["id", "name", "color"]),
    tasks: only("tasks", [
      "id",
      "projectId",
      "number",
      "title",
      "description",
      "statusId",
      "priority",
      "parentId",
      "dueDate",
      "position",
    ]).map((task, index) => ({
      ...task,
      deleted: rows("tasks")[index]?.deletedAt !== null,
    })),
    comments: only("comments", ["id", "taskId", "body"]),
  };
}

describe("S45-02 a demo export loads into a server", () => {
  it("imports into an empty workspace, and exporting that gives the same data", async () => {
    const local = setupLocal({ seed: "sample" });
    const first = local.store.read().tasks[0];
    if (!first) throw new Error("The sample data has tasks.");
    await local.comments.create(first.id, { body: "From the demo" });
    const demo = buildDemoExport(local.store.read(), {
      now: "2026-11-04T09:00:00.000Z",
      appVersion: "0.1.0",
      workspaceId: "20000000-0000-7000-8000-000000000001",
      timezone: "Asia/Kolkata",
    });

    const target = await addWorkspace(pool, "My studio");
    const counts = await importWorkspace({ pool, workspaceId: target, document: demo });
    expect(counts.tasks).toBe(demo.tasks.length);
    expect(counts.comments).toBe(1);

    const copy = await exported(target);
    expect(essentials(copy)).toEqual(essentials(demo));
    // The receiving workspace keeps its own name.
    expect(copy.workspace.name).toBe("My studio");
    expect(copy.workspace.timezone).toBe("Asia/Kolkata");
  });
});
