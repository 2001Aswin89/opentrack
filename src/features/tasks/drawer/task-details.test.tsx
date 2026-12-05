// @vitest-environment jsdom
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef, type RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setupLocal } from "@/client/local/testing";
// The app loads the Markdown renderer when Preview first opens; loading it here keeps the
// Preview tests from waiting on that import, whose speed varies (S13-03).
import "@/components/markdown-text";
import type { Repositories } from "@/client/repositories";
import { parseListState } from "@/lib/nav/list-state";
import { renderWithApp, TEST_ME } from "@/test/render-with-app";

import { TaskDetails } from "./task-details";

async function setup(options: { failUpdates?: boolean } = {}) {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  await local.tasks.create({ projectId: project.id, title: "Design the home page" });
  const withStatuses = await local.projects.get("WEB");
  const repositories: Repositories = {
    projects: local.projects,
    statuses: local.statuses,
    labels: local.labels,
    tasks: options.failUpdates
      ? { ...local.tasks, update: () => Promise.reject(new Error("offline")) }
      : local.tasks,
  };
  const onClose = vi.fn();
  const closeRequestRef = createRef<() => void>() as RefObject<() => void>;
  closeRequestRef.current = onClose;
  renderWithApp(
    <TaskDetails
      project={withStatuses}
      taskKey="WEB-1"
      view="list"
      state={parseListState(new URLSearchParams("task=WEB-1"))}
      onClose={onClose}
      closeRequestRef={closeRequestRef}
    />,
    { repositories, route: { name: "project", key: "WEB", view: "list" } },
  );
  await screen.findByDisplayValue("Design the home page");
  return { local, onClose, closeRequestRef, user: userEvent.setup() };
}

const description = () => screen.getByLabelText("Description");

describe("task drawer text editing", () => {
  afterEach(() => cleanup());

  it("S4-12 saves the description after a pause in typing, and announces it", async () => {
    const { local, user } = await setup();
    await user.type(description(), "Phone first.");
    // Nothing is saved while typing continues.
    expect((await local.tasks.getByKey("WEB-1")).description).toBe("");
    await waitFor(() => expect(screen.getByText("Saved")).toBeTruthy(), { timeout: 3000 });
    expect((await local.tasks.getByKey("WEB-1")).description).toBe("Phone first.");
    expect(screen.getByText("Saved").getAttribute("aria-live")).toBe("polite");
  });

  it("S4-12 saves at once when the description loses focus or the drawer closes", async () => {
    const { local, user, closeRequestRef, onClose } = await setup();
    await user.type(description(), "Blur");
    await user.tab();
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).description).toBe("Blur"),
    );

    await user.type(description(), " and close");
    closeRequestRef.current();
    expect(onClose).toHaveBeenCalled();
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).description).toBe("Blur and close"),
    );
  });

  it("S13-03 Preview saves at once and shows the text formatted; Write brings the text back", async () => {
    const { local, user } = await setup();
    await user.type(description(), "Call **Asha** first");
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    // Leaving the text area saved it, without waiting for the pause.
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).description).toBe("Call **Asha** first"),
    );
    expect((await screen.findByText("Asha")).tagName).toBe("STRONG");
    await user.click(screen.getByRole("tab", { name: "Write" }));
    expect(description()).toHaveProperty("value", "Call **Asha** first");
  });

  it("S13-03 an unsaved description still warns before leaving while previewed", async () => {
    const { user } = await setup({ failUpdates: true });
    await user.type(description(), "Not saved");
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    await screen.findByText("Not saved");
    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);
  });

  it("S13-04 an empty description previews as Nothing to preview", async () => {
    const { user } = await setup();
    await user.click(screen.getByRole("tab", { name: "Preview" }));
    expect(screen.getByText("Nothing to preview")).toBeTruthy();
  });

  it("S4-11 saves the title on Enter and refuses an empty title", async () => {
    const { local, user } = await setup();
    const title = screen.getByLabelText("Task title");
    await user.clear(title);
    await user.type(title, "Design the menu page{Enter}");
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).title).toBe("Design the menu page"),
    );

    await user.clear(title);
    await user.keyboard("{Enter}");
    expect(screen.getByText("Enter a task title.")).toBeTruthy();
    expect((await local.tasks.getByKey("WEB-1")).title).toBe("Design the menu page");
  });

  it("S4-14 a conflicting edit keeps the text and offers Keep my change", async () => {
    const { local, user } = await setup();
    // Another tab renames the task after this drawer loaded it.
    const task = await local.tasks.getByKey("WEB-1");
    await local.tasks.update(task.id, { title: "Renamed elsewhere", textVersion: 1 });

    await user.type(description(), "Mine");
    await user.tab();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("changed somewhere else");
    expect((description() as HTMLTextAreaElement).value).toBe("Mine");

    await user.click(screen.getByRole("button", { name: "Keep my change" }));
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).description).toBe("Mine"),
    );
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("S4-14 Show the latest version drops the edit", async () => {
    const { local, user } = await setup();
    const task = await local.tasks.getByKey("WEB-1");
    await local.tasks.update(task.id, { description: "Theirs", textVersion: 1 });
    await user.type(description(), "Mine");
    await user.tab();
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: "Show the latest version" }));
    await waitFor(() => expect((description() as HTMLTextAreaElement).value).toBe("Theirs"));
  });

  it("S4-15 a failed save warns before leaving the page and before closing", async () => {
    const { user, closeRequestRef, onClose } = await setup({ failUpdates: true });
    await user.type(description(), "Unsaved");
    await user.tab();
    expect((await screen.findByRole("alert")).textContent).toContain("Couldn’t save");

    const leaving = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leaving);
    expect(leaving.defaultPrevented).toBe(true);

    closeRequestRef.current();
    expect(onClose).not.toHaveBeenCalled();
    expect(await screen.findByRole("alertdialog", { name: "Close without saving?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Close without saving" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("S4-26 assigns the task to me from the drawer", async () => {
    const { local, user } = await setup();
    await user.click(screen.getByRole("button", { name: /^Assignee: Unassigned/ }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Me" }));
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).assigneeId).toBe(TEST_ME.id),
    );
  });
});
