import { afterEach, describe, expect, it, vi } from "vitest";

import { DEMO_SCHEMA_VERSION } from "./local-data";
import { DEMO_STORAGE_KEY, LocalStore, type KeyValueStorage } from "./local-store";

class CountingStorage implements KeyValueStorage {
  readonly items = new Map<string, string>();
  writes = 0;
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.writes++;
    this.items.set(key, value);
  }
}

const project = (key: string) => ({ key }) as unknown as import("@/shared/schemas/project").Project;

describe("LocalStore", () => {
  afterEach(() => vi.useRealTimers());

  it("S1-18 batches several changes made in one task into one write", () => {
    vi.useFakeTimers();
    const storage = new CountingStorage();
    const store = new LocalStore({ storage, writes: "batched" });
    store.update((d) => ({ ...d, projects: [project("A")] }));
    store.update((d) => ({ ...d, projects: [...d.projects, project("B")] }));
    expect(storage.writes).toBe(0);
    vi.runAllTimers();
    expect(storage.writes).toBe(1);
    expect(storage.items.get(DEMO_STORAGE_KEY)).toContain('"B"');
  });

  it("S1-18 writes before the next task, so a new tab sees the change", () => {
    vi.useFakeTimers();
    const storage = new CountingStorage();
    new LocalStore({ storage, writes: "batched" }).update((d) => ({
      ...d,
      projects: [project("A")],
    }));
    vi.advanceTimersByTime(0);
    expect(new LocalStore({ storage }).read().projects).toHaveLength(1);
  });

  it("S1-17 reloads data written by another tab", () => {
    const storage = new CountingStorage();
    const store = new LocalStore({ storage, writes: "immediate" });
    storage.setItem(
      DEMO_STORAGE_KEY,
      JSON.stringify({ schemaVersion: DEMO_SCHEMA_VERSION, projects: [project("X")] }),
    );
    expect(store.read().projects).toHaveLength(0);
    store.reload();
    expect(store.read().projects).toHaveLength(1);
  });

  it("S1-16 keeps working in memory when storage refuses writes", () => {
    const storage: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    const store = new LocalStore({ storage, writes: "immediate" });
    store.update((d) => ({ ...d, projects: [project("A")] }));
    expect(store.read().projects).toHaveLength(1);
  });
});

describe("S47-01 a failed save is reported", () => {
  it("tells its owner when storage refuses a write, and keeps the data in memory", () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      },
    };
    let failures = 0;
    const store = new LocalStore({
      storage: full,
      writes: "immediate",
      onSaveFailed: () => failures++,
    });
    store.update((data) => ({ ...data, labels: [] }));
    expect(failures).toBe(1);
    expect(store.read().labels).toEqual([]);
  });
});
