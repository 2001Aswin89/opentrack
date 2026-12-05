import { describe, expect, it } from "vitest";

import type { Repositories } from "@/client/repositories";
import { isAppError } from "@/shared/errors";
import { COMMENT_MAX_LENGTH, isEdited } from "@/shared/schemas/comment";

/**
 * Comment behaviour every data source shares (LLD-backend 4.10; docs/TEST-PLAN.md S34-01 to
 * S34-04): the browser store the demo runs on, the Postgres services and the HTTP API.
 */

export type CommentsSubject = Repositories & {
  clock: { now(): Date; advance(ms: number): void };
  me: string;
};

const failsWith = (code: Parameters<typeof isAppError>[1]) => (error: unknown) =>
  isAppError(error, code);

export function describeCommentsConformance(
  implementation: string,
  make: () => Promise<CommentsSubject>,
) {
  async function withTask() {
    const subject = await make();
    const project = await subject.projects.create({ name: "Website", key: "WEB" });
    const task = await subject.tasks.create({ projectId: project.id, title: "Home page" });
    return { ...subject, project, task };
  }

  describe(`${implementation}: comments`, () => {
    it("S34-01 adds comments oldest first, by the person, with the text trimmed", async () => {
      const { comments, task, clock, me } = await withTask();
      const first = await comments.create(task.id, { body: "  First thought  " });
      clock.advance(1000);
      const second = await comments.create(task.id, { body: "Second, with **markdown**" });
      expect(first).toMatchObject({
        taskId: task.id,
        authorId: me,
        body: "First thought",
        deletedAt: null,
      });
      expect(first.createdAt).toBe(first.updatedAt);
      expect(isEdited(first)).toBe(false);
      const page = await comments.list(task.id);
      expect(page.data.map((c) => c.id)).toEqual([first.id, second.id]);
      expect(page.nextCursor).toBeNull();
    });

    it("S34-01 pages through many comments without gaps", async () => {
      const { comments, task, clock } = await withTask();
      for (let i = 0; i < 5; i += 1) {
        await comments.create(task.id, { body: `Comment ${i}` });
        clock.advance(1000);
      }
      const first = await comments.list(task.id, { limit: 2 });
      const second = await comments.list(task.id, { limit: 2, cursor: first.nextCursor ?? "" });
      const third = await comments.list(task.id, { limit: 2, cursor: second.nextCursor ?? "" });
      expect([...first.data, ...second.data, ...third.data].map((c) => c.body)).toEqual([
        "Comment 0",
        "Comment 1",
        "Comment 2",
        "Comment 3",
        "Comment 4",
      ]);
      expect(third.nextCursor).toBeNull();
    });

    it("S34-02 refuses an empty or too long comment, and one on a missing or deleted task", async () => {
      const { comments, tasks, task } = await withTask();
      await expect(comments.create(task.id, { body: "   " })).rejects.toSatisfy(
        (error) => isAppError(error, "validation_failed") && error.fieldErrors[0]?.path === "body",
      );
      await expect(
        comments.create(task.id, { body: "x".repeat(COMMENT_MAX_LENGTH + 1) }),
      ).rejects.toSatisfy(failsWith("validation_failed"));
      await tasks.remove(task.id);
      await expect(comments.create(task.id, { body: "Hello" })).rejects.toSatisfy(
        failsWith("not_found"),
      );
      await expect(comments.list(task.id)).rejects.toSatisfy(failsWith("not_found"));
    });

    it("S34-02 takes no comments in an archived project", async () => {
      const { comments, projects, project, task } = await withTask();
      const comment = await comments.create(task.id, { body: "Before" });
      await projects.setArchived(project.id, true);
      await expect(comments.create(task.id, { body: "After" })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      await expect(comments.update(comment.id, { body: "Changed" })).rejects.toSatisfy(
        failsWith("project_archived"),
      );
      expect((await comments.list(task.id)).data.map((c) => c.body)).toEqual(["Before"]);
    });

    it("S34-03 edits a comment, which then counts as edited", async () => {
      const { comments, task, clock } = await withTask();
      const comment = await comments.create(task.id, { body: "Draft" });
      clock.advance(60_000);
      const edited = await comments.update(comment.id, { body: "Final" });
      expect(edited).toMatchObject({ id: comment.id, body: "Final", createdAt: comment.createdAt });
      expect(edited.updatedAt).toBe(clock.now().toISOString());
      expect(isEdited(edited)).toBe(true);
      expect((await comments.list(task.id)).data[0]?.body).toBe("Final");
      await expect(comments.update(comment.id, { body: "" })).rejects.toSatisfy(
        failsWith("validation_failed"),
      );
    });

    it("S34-04 deletes a comment, leaving a marker without its text", async () => {
      const { comments, task } = await withTask();
      const kept = await comments.create(task.id, { body: "Kept" });
      const gone = await comments.create(task.id, { body: "Secret" });
      await comments.remove(gone.id);
      const { data } = await comments.list(task.id);
      expect(data.map((c) => [c.id, c.body, c.deletedAt === null])).toEqual([
        [kept.id, "Kept", true],
        [gone.id, "", false],
      ]);
      expect(isEdited(data[1]!)).toBe(false);
      await expect(comments.remove(gone.id)).rejects.toSatisfy(failsWith("not_found"));
      await expect(comments.update(gone.id, { body: "Back" })).rejects.toSatisfy(
        failsWith("not_found"),
      );
    });

    it("S34-04 answers not found for a comment that does not exist", async () => {
      const { comments } = await withTask();
      const missing = "10000000-0000-7000-8000-999999999999";
      await expect(comments.update(missing, { body: "x" })).rejects.toSatisfy(
        failsWith("not_found"),
      );
      await expect(comments.remove(missing)).rejects.toSatisfy(failsWith("not_found"));
    });
  });
}
