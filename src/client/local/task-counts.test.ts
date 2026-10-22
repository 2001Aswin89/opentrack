import { describe, expect, it } from "vitest";

import { setupLocal } from "./testing";

describe("S11-06 counting tasks by status or priority", () => {
  async function project() {
    const local = setupLocal();
    const created = await local.projects.create({ name: "Website", key: "WEB" });
    const { statuses } = await local.projects.get("WEB");
    const [backlog, todo] = statuses;
    const add = (title: string, statusId: string, priority: 0 | 1 | 2 | 3 | 4) =>
      local.tasks.create({ projectId: created.id, title, statusId, priority });
    await add("Logo", backlog!.id, 3);
    await add("Menu", backlog!.id, 0);
    await add("Domain", todo!.id, 3);
    await add("Invoice for logo", todo!.id, 4);
    return { ...local, projectId: created.id, backlog: backlog!.id, todo: todo!.id };
  }

  it("counts per status and per priority, leaving out empty groups", async () => {
    const { tasks, projectId, backlog, todo } = await project();
    expect(await tasks.counts({ projectId }, "status")).toEqual({ [backlog]: 2, [todo]: 2 });
    expect(await tasks.counts({ projectId }, "priority")).toEqual({ "0": 1, "3": 2, "4": 1 });
  });

  it("follows the same filters as the list, including several statuses at once", async () => {
    const { tasks, projectId, backlog } = await project();
    expect(await tasks.counts({ projectId, q: "logo" }, "priority")).toEqual({ "3": 1, "4": 1 });
    expect(await tasks.counts({ projectId, statusIds: [backlog] }, "priority")).toEqual({
      "0": 1,
      "3": 1,
    });
    const page = await tasks.list({ projectId, statusIds: [backlog], priority: [3] });
    expect(page.data.map((task) => task.title)).toEqual(["Logo"]);
  });
});
