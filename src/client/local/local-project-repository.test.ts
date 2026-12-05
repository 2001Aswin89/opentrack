import { describe, expect, it } from "vitest";

import { isAppError } from "@/shared/errors";

import { createLocalRepositories } from ".";
import { DEMO_STORAGE_KEY, type KeyValueStorage } from "./local-store";

class MemoryStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

function setup(storage = new MemoryStorage()) {
  let n = 0;
  const { repositories } = createLocalRepositories({
    storage,
    writes: "immediate",
    clock: () => new Date("2026-10-14T10:00:00.000Z"),
    newId: () => `00000000-0000-7000-8000-${String(++n).padStart(12, "0")}`,
  });
  return { projects: repositories.projects, storage };
}

describe("local project repository", () => {
  it("creates a project with a suggested key and the next colour", async () => {
    const { projects } = setup();
    const created = await projects.create({ name: "Malabar Bakes website" });
    expect(created).toMatchObject({ key: "MBW", color: "blue", version: 1, archivedAt: null });
    expect(created.createdAt).toBe("2026-10-14T10:00:00.000Z");
  });

  it("gives the second project the next colour and a free key", async () => {
    const { projects } = setup();
    await projects.create({ name: "Invoices" });
    const second = await projects.create({ name: "Invoices" });
    expect(second).toMatchObject({ key: "INV2", color: "purple" });
  });

  it("rejects a key that is already taken", async () => {
    const { projects } = setup();
    await projects.create({ name: "Website", key: "WEB" });
    await expect(projects.create({ name: "Other", key: "WEB" })).rejects.toSatisfy((error) =>
      isAppError(error, "key_taken"),
    );
  });

  it("rejects invalid input with field errors", async () => {
    const { projects } = setup();
    await expect(projects.create({ name: "   " })).rejects.toSatisfy(
      (error) => isAppError(error, "validation_failed") && error.fieldErrors[0]?.path === "name",
    );
  });

  it("finds projects by key, case-insensitively, or by id", async () => {
    const { projects } = setup();
    const created = await projects.create({ name: "Website", key: "WEB" });
    expect((await projects.get("web")).id).toBe(created.id);
    expect((await projects.get(created.id)).key).toBe("WEB");
    await expect(projects.get("NOPE")).rejects.toSatisfy((error) => isAppError(error, "not_found"));
  });

  it("lists active projects sorted by name", async () => {
    const { projects } = setup();
    await projects.create({ name: "Zebra" });
    await projects.create({ name: "Apple" });
    const page = await projects.list();
    expect(page.data.map((p) => p.name)).toEqual(["Apple", "Zebra"]);
    expect(page.nextCursor).toBeNull();
  });

  it("persists to storage and reloads from it", async () => {
    const storage = new MemoryStorage();
    await setup(storage).projects.create({ name: "Website", key: "WEB" });
    expect(storage.items.get(DEMO_STORAGE_KEY)).toContain('"WEB"');
    const reloaded = setup(storage).projects;
    expect((await reloaded.get("WEB")).name).toBe("Website");
  });

  it("starts empty when stored data is corrupt", async () => {
    const storage = new MemoryStorage();
    storage.setItem(DEMO_STORAGE_KEY, "{not json");
    expect((await setup(storage).projects.list()).data).toEqual([]);
  });

  it("returns copies, so callers cannot change stored data", async () => {
    const { projects } = setup();
    const created = await projects.create({ name: "Website", key: "WEB" });
    created.name = "Changed";
    expect((await projects.get("WEB")).name).toBe("Website");
  });
});
