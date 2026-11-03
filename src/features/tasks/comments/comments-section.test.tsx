// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { setupLocal } from "@/client/local/testing";
import type { Repositories } from "@/client/repositories";
import { renderWithApp } from "@/test/render-with-app";

import { CommentsSection } from "./comments-section";

/** Comments in the task drawer (docs/TEST-PLAN.md S34-07, S34-08). */

afterEach(cleanup);

async function setup(options: { readOnly?: boolean; failCreate?: boolean } = {}) {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  const task = await local.tasks.create({ projectId: project.id, title: "Home page" });
  const repositories: Repositories = {
    ...local,
    comments: {
      ...local.comments,
      create: options.failCreate
        ? () => Promise.reject(new Error("offline"))
        : local.comments.create,
    },
  };
  renderWithApp(<CommentsSection task={task} readOnly={options.readOnly ?? false} />, {
    repositories,
    route: { name: "project", key: "WEB", view: "list" },
  });
  await screen.findByText("No comments yet.");
  return { local, task, user: userEvent.setup() };
}

describe("S34-07 writing, changing and deleting comments", () => {
  it(
    "adds a comment with the button or Ctrl+Enter, and clears the box",
    { timeout: 20_000 },
    async () => {
      const { user, local, task } = await setup();
      const box = screen.getByLabelText("Add a comment");
      expect(screen.getByRole("button", { name: "Comment" })).toHaveProperty("disabled", true);
      await user.type(box, "First note");
      await user.click(screen.getByRole("button", { name: "Comment" }));
      // The markdown renderer loads the first time a comment is shown.
      expect(await screen.findByText("First note", undefined, { timeout: 8000 })).toBeTruthy();
      expect((box as HTMLTextAreaElement).value).toBe("");

      await user.type(box, "Second note");
      await user.keyboard("{Control>}{Enter}{/Control}");
      expect(await screen.findByText("Second note")).toBeTruthy();
      expect((await local.comments.list(task.id)).data.map((c) => c.body)).toEqual([
        "First note",
        "Second note",
      ]);
      expect(screen.getAllByText("You")).toHaveLength(2);
    },
  );

  it("edits a comment, which then says edited", async () => {
    const { user, local, task } = await setup();
    await user.type(screen.getByLabelText("Add a comment"), "Draft");
    await user.click(screen.getByRole("button", { name: "Comment" }));
    await screen.findByText("Draft");
    local.clock.advance(60_000);

    await user.click(screen.getByRole("button", { name: "Edit comment" }));
    const edit = screen.getByLabelText("Edit your comment");
    expect(document.activeElement).toBe(edit);
    await user.clear(edit);
    await user.type(edit, "Final");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Final")).toBeTruthy();
    expect(screen.getByText("edited")).toBeTruthy();
    expect((await local.comments.list(task.id)).data[0]?.body).toBe("Final");
  });

  it("deletes a comment after a confirmation, leaving a marker", async () => {
    const { user } = await setup();
    await user.type(screen.getByLabelText("Add a comment"), "Oops");
    await user.click(screen.getByRole("button", { name: "Comment" }));
    await screen.findByText("Oops");
    await user.click(screen.getByRole("button", { name: "Delete comment…" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete comment" }));
    expect(await screen.findByText("Comment deleted")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Oops")).toBeNull());
  });

  it("keeps the text when sending fails, and says so", async () => {
    const { user } = await setup({ failCreate: true });
    const box = screen.getByLabelText("Add a comment");
    await user.type(box, "Do not lose me");
    await user.click(screen.getByRole("button", { name: "Comment" }));
    expect(await screen.findByText("The comment was not saved. Try again.")).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("Do not lose me");
  });
});

describe("S34-08 archived projects show comments read-only", () => {
  it("has no composer and no actions", async () => {
    await setup({ readOnly: true });
    expect(screen.queryByLabelText("Add a comment")).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit comment" })).toBeNull();
  });
});
