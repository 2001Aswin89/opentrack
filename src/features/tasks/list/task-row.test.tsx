// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { setupLocal } from "@/client/local/testing";
import type { Repositories } from "@/client/repositories";
import { parseListState } from "@/lib/nav/list-state";
import { renderWithApp } from "@/test/render-with-app";

import { TaskRow } from "./task-row";

async function setup(update?: Repositories["tasks"]["update"]) {
  const local = setupLocal();
  const created = await local.projects.create({ name: "Website", key: "WEB" });
  const task = await local.tasks.create({ projectId: created.id, title: "Send the invoice" });
  const project = await local.projects.get("WEB");
  const repositories: Repositories = {
    ...local,
    tasks: update ? { ...local.tasks, update } : local.tasks,
  };
  renderWithApp(
    <div role="table">
      <div role="rowgroup">
        <TaskRow
          task={task}
          project={project}
          state={parseListState(new URLSearchParams())}
          today="2026-10-14"
          now={new Date(2026, 9, 14)}
          readOnly={false}
        />
      </div>
    </div>,
    { repositories, route: { name: "project", key: "WEB", view: "list" } },
  );
  return { local, task, user: userEvent.setup() };
}

/** The row's priority control (one control; on narrow lists its text is hidden by CSS). */
const priorityButton = (name: RegExp) => screen.getAllByRole("button", { name })[0];

describe("list row inline edits", () => {
  afterEach(() => cleanup());

  it("S4-07 a failed change shows at once, then rolls back with a notification", async () => {
    let fail: (error: Error) => void = () => undefined;
    const { user } = await setup(
      () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    );
    await user.click(priorityButton(/^Priority of WEB-1: No priority/)!);
    await user.click(await screen.findByRole("menuitemradio", { name: "High" }));

    // Shown at once, before the save finishes.
    expect(priorityButton(/^Priority of WEB-1: High/)).toBeTruthy();
    fail(new Error("offline"));
    await waitFor(() => expect(priorityButton(/^Priority of WEB-1: No priority/)).toBeTruthy());
    expect(await screen.findAllByText("Something went wrong. Try again.")).not.toHaveLength(0);
  });

  it("S4-06 the due date turns into a date field when clicked, and saves", async () => {
    const { local, task, user } = await setup();
    await user.click(screen.getByRole("button", { name: "Due date of WEB-1: No due date" }));
    const field = screen.getByLabelText<HTMLInputElement>("Due date of WEB-1");
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: "2027-01-15" } });
    await waitFor(async () => expect((await local.tasks.get(task.id)).dueDate).toBe("2027-01-15"));
  });

  it("S4-06 the due date turns into a date field from the keyboard too", async () => {
    const { user } = await setup();
    screen.getByRole("button", { name: "Due date of WEB-1: No due date" }).focus();
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(screen.getByLabelText("Due date of WEB-1"));
  });

  it("S4-06 a change saves", async () => {
    const { local, task, user } = await setup();
    await user.click(priorityButton(/^Priority of WEB-1: No priority/)!);
    await user.click(await screen.findByRole("menuitemradio", { name: "Urgent" }));
    await waitFor(async () => expect((await local.tasks.get(task.id)).priority).toBe(4));
  });
});
