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

type Local = ReturnType<typeof setupLocal>;

async function setup(
  options: {
    failUpdates?: boolean;
    labels?: string[];
    /** Replaces saving a task's fields, so a test can decide when each save finishes. */
    update?: (local: Local) => Repositories["tasks"]["update"];
    /** Replaces creating a label. */
    createLabel?: (local: Local) => Repositories["labels"]["create"];
  } = {},
) {
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  await local.tasks.create({ projectId: project.id, title: "Design the home page" });
  for (const name of options.labels ?? []) await local.labels.create({ name });
  const withStatuses = await local.projects.get("WEB");
  const update = options.failUpdates
    ? () => Promise.reject(new Error("offline"))
    : (options.update?.(local) ?? local.tasks.update);
  const repositories: Repositories = {
    projects: local.projects,
    statuses: local.statuses,
    labels: { ...local.labels, create: options.createLabel?.(local) ?? local.labels.create },
    tasks: { ...local.tasks, update },
    comments: local.comments,
    members: local.members,
  };
  const onClose = vi.fn();
  const closeRequestRef = createRef<() => void>() as RefObject<() => void>;
  closeRequestRef.current = onClose;
  const app = renderWithApp(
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
  return { local, onClose, closeRequestRef, queryClient: app.queryClient, user: userEvent.setup() };
}

const description = () => screen.getByLabelText("Description");

/** Saves that wait until the test lets them finish, oldest first. */
function heldSaves() {
  const held: { finish: () => void; fail: () => void }[] = [];
  const update =
    (local: Local): Repositories["tasks"]["update"] =>
    (id, input) =>
      new Promise((resolve, reject) => {
        held.push({
          finish: () => resolve(local.tasks.update(id, input)),
          fail: () => reject(new Error("offline")),
        });
      });
  return { held, update };
}

/** Every value the labels field shows, in order, including ones gone by the next paint. */
function watchLabelsField() {
  const shown: string[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const name = (record.target as Element).getAttribute("aria-label") ?? "";
      if (name.startsWith("Labels:")) shown.push(name);
    }
  });
  observer.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-label"],
  });
  return { shown, stop: () => observer.disconnect() };
}

const labelNames = async (local: Local) =>
  (await local.tasks.getByKey("WEB-1")).labels.map((label) => label.name);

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

describe("task drawer field edits", () => {
  afterEach(() => cleanup());

  it("S4-16 a changed label stays on screen until the saved task has replaced it", async () => {
    const { local, user } = await setup({ labels: ["Admin"] });
    const field = watchLabelsField();
    await user.click(screen.getByRole("button", { name: /^Labels:/ }));
    await user.click(await screen.findByRole("checkbox", { name: "Admin" }));
    await waitFor(async () => expect(await labelNames(local)).toEqual(["Admin"]));
    // Long enough for every update of this save to reach the screen.
    await new Promise((resolve) => setTimeout(resolve, 50));
    field.stop();
    const afterTheClick = field.shown.slice(field.shown.indexOf("Labels: Admin"));
    expect(new Set(afterTheClick)).toEqual(new Set(["Labels: Admin"]));
  });

  it("S4-16 a label ticked while another is being created is kept", async () => {
    let finishCreating: () => void = () => undefined;
    const { local, user } = await setup({
      labels: ["Admin"],
      createLabel: (l) => (input) =>
        new Promise((resolve) => {
          finishCreating = () => resolve(l.labels.create(input));
        }),
    });
    await user.click(screen.getByRole("button", { name: /^Labels:/ }));
    await user.type(await screen.findByLabelText("Find or create a label"), "Ad");
    await user.click(screen.getByRole("button", { name: "Create label “Ad”" }));
    await user.click(screen.getByRole("checkbox", { name: "Admin" }));
    await waitFor(async () => expect(await labelNames(local)).toEqual(["Admin"]));

    finishCreating();
    await waitFor(async () => expect(await labelNames(local)).toEqual(["Admin", "Ad"]));
  });

  it("S4-07 an older save that fails says so and keeps the newest edit on screen", async () => {
    const saves = heldSaves();
    const { user } = await setup({ labels: ["Admin", "Photos"], update: saves.update });
    await user.click(screen.getByRole("button", { name: /^Labels:/ }));
    await user.click(await screen.findByRole("checkbox", { name: "Admin" }));
    await user.click(screen.getByRole("checkbox", { name: "Photos" }));

    saves.held[0]!.fail();
    expect(await screen.findAllByText("Something went wrong. Try again.")).not.toHaveLength(0);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Admin" }).checked).toBe(true);
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Photos" }).checked).toBe(true);
  });

  it("S4-07 an edit to a second field does not leave the first stuck on its old edit", async () => {
    const saves = heldSaves();
    const { local, queryClient, user } = await setup({ update: saves.update });
    await user.click(screen.getByRole("button", { name: /^Priority:/ }));
    await user.click(await screen.findByRole("menuitemradio", { name: "High" }));
    await user.click(screen.getByRole("button", { name: /^Assignee:/ }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Me" }));
    saves.held[0]!.finish();
    saves.held[1]!.finish();
    await waitFor(async () =>
      expect((await local.tasks.getByKey("WEB-1")).assigneeId).toBe(TEST_ME.id),
    );

    // Another tab sets the priority back: the drawer follows the saved task, not the old edit.
    const task = await local.tasks.getByKey("WEB-1");
    await local.tasks.update(task.id, { priority: 0 });
    await queryClient.invalidateQueries();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /^Priority: No priority/ })).toBeTruthy(),
    );
  });
});
