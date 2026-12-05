import { afterAll, describe, expect, it } from "vitest";

import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { isAppError } from "@/shared/errors";
import { newId } from "@/shared/ids";

import { addWorkspace, testPool } from "../data/testing/database";
import { withTx } from "../data/tx";
import { purgeDeletedTasks } from "../data/queries/maintenance";

import { createComment, deleteComment, listComments, updateComment } from "./comment.service";
import type { ServiceContext } from "./context";
import { createProject } from "./project.service";
import { createTask, removeTask } from "./task.service";

/** Comment rules only the server can show (docs/TEST-PLAN.md S34-05, S34-06). */

const pool = testPool();
afterAll(() => pool.end());

async function contexts() {
  const clock = testClock();
  const workspaceId = await addWorkspace(pool);
  const as = (actorId: string): ServiceContext => ({
    pool,
    workspaceId,
    now: clock.now,
    newId,
    translate: t,
    actorId,
  });
  return { asi: as("person-a"), other: as("person-b"), clock, workspaceId };
}

describe("S34-05 only the author changes a comment", () => {
  it("refuses another person's edit and delete, and keeps the comment as it was", async () => {
    const { asi, other } = await contexts();
    const project = await createProject(asi, { name: "Website", key: "WEB" });
    const task = await createTask(asi, { projectId: project.id, title: "Home page" });
    const comment = await createComment(asi, task.id, { body: "Mine" });
    for (const attempt of [
      () => updateComment(other, comment.id, { body: "Theirs" }),
      () => deleteComment(other, comment.id),
    ]) {
      await expect(attempt()).rejects.toSatisfy((error) => isAppError(error, "forbidden"));
    }
    expect((await listComments(other, task.id)).data).toMatchObject([
      { body: "Mine", authorId: "person-a", deletedAt: null },
    ]);
  });

  it("keeps workspaces apart: a comment id from another workspace is not found", async () => {
    const first = await contexts();
    const second = await contexts();
    const project = await createProject(first.asi, { name: "Website", key: "WEB" });
    const task = await createTask(first.asi, { projectId: project.id, title: "Home page" });
    const comment = await createComment(first.asi, task.id, { body: "Private" });
    await expect(deleteComment(second.asi, comment.id)).rejects.toSatisfy((error) =>
      isAppError(error, "not_found"),
    );
    await expect(listComments(second.asi, task.id)).rejects.toSatisfy((error) =>
      isAppError(error, "not_found"),
    );
  });
});

describe("S34-06 comments go with their task", () => {
  it("are purged with a task deleted long ago", async () => {
    const { asi, workspaceId } = await contexts();
    const project = await createProject(asi, { name: "Website", key: "WEB" });
    const task = await createTask(asi, { projectId: project.id, title: "Old" });
    await createComment(asi, task.id, { body: "Soon gone" });
    await removeTask(asi, task.id);
    const later = new Date(Date.now() + 365 * 86_400_000);
    await withTx(pool, (db) => purgeDeletedTasks(db, later, 1000));
    const { rows } = await pool.query(
      "select count(*)::int as n from comment where workspace_id = $1",
      [workspaceId],
    );
    expect(rows[0]?.n).toBe(0);
  });
});
