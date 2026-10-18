import { describe, expect, it } from "vitest";

import { isAppError } from "@/shared/errors";

import { DEMO_STORAGE_KEY } from "./local-store";
import { MemoryStorage, setupLocal } from "./testing";

describe("local project repository", () => {
  it("creates a project with a suggested key, the next colour and default statuses", async () => {
    const { projects, clock } = setupLocal();
    const created = await projects.create({ name: "Malabar Bakes website" });
    expect(created).toMatchObject({ key: "MBW", color: "blue", version: 1, archivedAt: null });
    expect(created.createdAt).toBe(clock.now().toISOString());

    const { statuses } = await projects.get("MBW");
    expect(statuses.map((s) => [s.name, s.category])).toEqual([
      ["Backlog", "todo"],
      ["To do", "todo"],
      ["In progress", "active"],
      ["Done", "done"],
    ]);
  });

  it("gives the second project the next colour and a free key", async () => {
    const { projects } = setupLocal();
    await projects.create({ name: "Invoices" });
    const second = await projects.create({ name: "Invoices" });
    expect(second).toMatchObject({ key: "INV2", color: "purple" });
  });

  it("rejects a key that is already taken", async () => {
    const { projects } = setupLocal();
    await projects.create({ name: "Website", key: "WEB" });
    await expect(projects.create({ name: "Other", key: "WEB" })).rejects.toSatisfy((error) =>
      isAppError(error, "key_taken"),
    );
  });

  it("rejects invalid input with field errors", async () => {
    const { projects } = setupLocal();
    await expect(projects.create({ name: "   " })).rejects.toSatisfy(
      (error) => isAppError(error, "validation_failed") && error.fieldErrors[0]?.path === "name",
    );
  });

  it("finds projects by key, case-insensitively, or by id", async () => {
    const { projects } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    expect((await projects.get("web")).id).toBe(created.id);
    expect((await projects.get(created.id)).key).toBe("WEB");
    await expect(projects.get("NOPE")).rejects.toSatisfy((error) => isAppError(error, "not_found"));
  });

  it("lists active projects sorted by name", async () => {
    const { projects } = setupLocal();
    await projects.create({ name: "Zebra" });
    await projects.create({ name: "Apple" });
    const page = await projects.list();
    expect(page.data.map((p) => p.name)).toEqual(["Apple", "Zebra"]);
    expect(page.nextCursor).toBeNull();
  });

  it("persists to storage and reloads from it", async () => {
    const storage = new MemoryStorage();
    await setupLocal({ storage }).projects.create({ name: "Website", key: "WEB" });
    expect(storage.items.get(DEMO_STORAGE_KEY)).toContain('"WEB"');
    const reloaded = setupLocal({ storage }).projects;
    expect((await reloaded.get("WEB")).statuses).toHaveLength(4);
  });

  it("S2-16 starts empty when stored data is corrupt", async () => {
    const storage = new MemoryStorage();
    storage.setItem(DEMO_STORAGE_KEY, "{not json");
    expect((await setupLocal({ storage }).projects.list()).data).toEqual([]);
  });

  it("returns copies, so callers cannot change stored data", async () => {
    const { projects } = setupLocal();
    const created = await projects.create({ name: "Website", key: "WEB" });
    created.name = "Changed";
    expect((await projects.get("WEB")).name).toBe("Website");
  });
});

describe("S2-15 local label repository", () => {
  it("creates labels with the default colour and lists them by name", async () => {
    const { labels } = setupLocal();
    await labels.create({ name: "Waiting", color: "yellow" });
    const design = await labels.create({ name: "design" });
    expect(design).toMatchObject({ color: "gray", version: 1 });
    expect((await labels.list()).map((l) => l.name)).toEqual(["design", "Waiting"]);
  });

  it("rejects a name already used, ignoring case", async () => {
    const { labels } = setupLocal();
    await labels.create({ name: "Invoice" });
    await expect(labels.create({ name: " INVOICE " })).rejects.toSatisfy(
      (error) => isAppError(error, "label_exists") && error.fieldErrors[0]?.path === "name",
    );
  });
});
