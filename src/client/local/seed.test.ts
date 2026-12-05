import { describe, expect, it } from "vitest";

import { t } from "@/lib/i18n";
import { ActivitySchema } from "@/shared/schemas/activity";
import { LabelSchema } from "@/shared/schemas/label";
import { ProjectSchema } from "@/shared/schemas/project";
import { StatusSchema } from "@/shared/schemas/status";
import { TaskSchema } from "@/shared/schemas/task";

import { DEMO_SCHEMA_VERSION, DEMO_USER_ID, upgradeDemoData } from "./local-data";
import { DEMO_STORAGE_KEY } from "./local-store";
import { SAMPLE_DATA } from "./sample-data";
import { MemoryStorage, sequentialIds, setupLocal } from "./testing";

describe("sample data", () => {
  it("S2-17 is added on a first visit and every entity matches the contract", async () => {
    const { projects, tasks, labels, store } = setupLocal({ seed: "sample" });

    const list = await projects.list();
    expect(list.data.map((p) => p.key).sort()).toEqual(["ATL", "GST", "MBW"]);
    expect(await labels.list()).toHaveLength(SAMPLE_DATA.labels.length);

    for (const project of list.data) {
      ProjectSchema.parse(project);
      const { statuses } = await projects.get(project.id);
      statuses.forEach((status) => StatusSchema.parse(status));
      for (const parent of (await tasks.list({ projectId: project.id })).data) {
        TaskSchema.parse(parent);
        const subtasks = await tasks.list({ projectId: project.id, parentId: parent.id });
        subtasks.data.forEach((subtask) => TaskSchema.parse(subtask));
      }
    }
    (await labels.list()).forEach((label) => LabelSchema.parse(label));
    store.read().activity.forEach((entry) => ActivitySchema.parse(entry));
  });

  it("S2-17 creates every sample task, with subtasks under their parents", async () => {
    const { store } = setupLocal({ seed: "sample" });
    const expected = SAMPLE_DATA.projects
      .flatMap((p) => p.tasks)
      .reduce((sum, task) => sum + 1 + (task.subtasks?.length ?? 0), 0);
    expect(store.read().tasks).toHaveLength(expected);
  });

  it("S2-17 gives due dates relative to today and assigns tasks to the demo user", async () => {
    const { projects, tasks } = setupLocal({ seed: "sample" });
    const { id: projectId } = await projects.get("MBW");
    const { data } = await tasks.list({ projectId, due: "overdue" });
    expect(data.map((task) => task.title)).toEqual(["Set up the domain and hosting"]);
    expect(data[0]).toMatchObject({ dueDate: "2026-10-13", assigneeId: DEMO_USER_ID });
  });

  it("S2-18 is written at once, so a second instance finds it instead of adding it again", () => {
    const storage = new MemoryStorage();
    const first = setupLocal({ storage, seed: "sample" });
    const second = setupLocal({ storage, seed: "sample" });
    expect(second.store.read().projects.map((p) => p.id)).toEqual(
      first.store.read().projects.map((p) => p.id),
    );
  });

  it("S3-18 comes back after a reset, replacing the visitor's changes", async () => {
    const { projects, reset } = setupLocal({ seed: "sample" });
    await projects.create({ name: "Website", key: "WEB" });
    reset();
    expect((await projects.list()).data.map((p) => p.key).sort()).toEqual(["ATL", "GST", "MBW"]);
  });

  it("S2-18 is not added when the browser already has demo data", async () => {
    const storage = new MemoryStorage();
    await setupLocal({ storage }).projects.create({ name: "Website", key: "WEB" });
    const { projects } = setupLocal({ storage, seed: "sample" });
    expect((await projects.list()).data.map((p) => p.key)).toEqual(["WEB"]);
  });
});

describe("S2-16 upgrading stored demo data", () => {
  const deps = { newId: sequentialIds(), translate: t };

  it("adds default statuses to projects saved by version 1", async () => {
    const storage = new MemoryStorage();
    const project = {
      id: "20000000-0000-7000-8000-000000000001",
      key: "WEB",
      name: "Website",
      description: "",
      color: "blue",
      archivedAt: null,
      version: 1,
      createdAt: "2026-10-01T10:00:00.000Z",
      updatedAt: "2026-10-01T10:00:00.000Z",
    };
    storage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ schemaVersion: 1, projects: [project] }));

    const { projects, tasks } = setupLocal({ storage, seed: "sample" });
    const { statuses } = await projects.get("WEB");
    expect(statuses).toHaveLength(4);
    // Saved at once, so the next load sees the same statuses instead of upgrading again.
    const saved = JSON.parse(storage.getItem(DEMO_STORAGE_KEY) ?? "{}");
    expect(saved.schemaVersion).toBe(DEMO_SCHEMA_VERSION);
    expect(saved.statuses.map((s: { id: string }) => s.id)).toEqual(statuses.map((s) => s.id));
    expect((await tasks.create({ projectId: project.id, title: "First task" })).key).toBe("WEB-1");
    expect((await projects.list()).data).toHaveLength(1); // no sample data on top
  });

  it("keeps current data as it is and rejects unknown shapes", () => {
    const current = {
      schemaVersion: DEMO_SCHEMA_VERSION,
      projects: [],
      statuses: [],
      tasks: [],
      labels: [],
      activity: [],
      comments: [],
    };
    expect(upgradeDemoData(current, deps)).toBe(current);
    expect(upgradeDemoData({ schemaVersion: 99 }, deps)).toBeNull();
    expect(upgradeDemoData({ schemaVersion: DEMO_SCHEMA_VERSION }, deps)).toBeNull();
    expect(upgradeDemoData("text", deps)).toBeNull();
  });
});
