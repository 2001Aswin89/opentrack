import { describe, expect, it } from "vitest";

import { TaskSchema } from "@/shared/schemas/task";

import { DEMO_STORAGE_KEY } from "./local-store";
import { MemoryStorage, setupLocal } from "./testing";
import { LARGE_SAMPLE_PROJECT, LARGE_SAMPLE_TASK_COUNT } from "./large-sample";

describe("S7-15 the large sample", () => {
  it("holds 5,000 valid tasks spread over the statuses, and is never saved", async () => {
    const storage = new MemoryStorage();
    const { projects, tasks, store } = setupLocal({ storage, seed: "large" });
    expect(store.read().tasks).toHaveLength(LARGE_SAMPLE_TASK_COUNT);

    const started = performance.now();
    const project = await projects.get(LARGE_SAMPLE_PROJECT.key);
    const board = await projects.board(project.id);
    const page = await tasks.list({ projectId: project.id });
    expect(performance.now() - started).toBeLessThan(2000);

    expect(board.columns.map((column) => column.count)).toEqual([1250, 1250, 1250, 1250]);
    expect(page.data).toHaveLength(50);
    page.data.forEach((task) => TaskSchema.parse(task));

    await tasks.create({ projectId: project.id, title: "One more" });
    store.flush();
    expect(storage.items.has(DEMO_STORAGE_KEY)).toBe(false);
  });
});
