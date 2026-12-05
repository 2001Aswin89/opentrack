// @vitest-environment jsdom
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { setupLocal } from "@/client/local/testing";
import type { Repositories } from "@/client/repositories";
import { renderWithApp } from "@/test/render-with-app";

import { QuickAdd } from "./quick-add";

describe("quick add", () => {
  afterEach(() => cleanup());

  it("S5-03 a second Enter while the first create is running makes no duplicate", async () => {
    const local = setupLocal();
    const project = await local.projects.create({ name: "Website", key: "WEB" });
    let release: () => void = () => undefined;
    let calls = 0;
    const repositories: Repositories = {
      ...local,
      tasks: {
        ...local.tasks,
        create: async (input) => {
          calls += 1;
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          return local.tasks.create(input);
        },
      },
    };
    renderWithApp(
      <QuickAdd projectId={project.id} label="Add a task to Backlog" focusRequest={1} />,
      { repositories },
    );
    const user = userEvent.setup();
    const input = screen.getByLabelText("Add a task to Backlog");
    expect(document.activeElement).toBe(input);
    await user.type(input, "Send the invoice{Enter}{Enter}");
    expect(calls).toBe(1);
    release();
    await waitFor(() => expect((input as HTMLInputElement).value).toBe(""));
    expect(document.activeElement).toBe(input);
    const { data } = await local.tasks.list({ projectId: project.id });
    expect(data.map((task) => task.title)).toEqual(["Send the invoice"]);
    expect(screen.getByText("Added WEB-1.")).toBeTruthy();
  });

  it("S5-05 takes focus only when asked for", async () => {
    const local = setupLocal();
    const project = await local.projects.create({ name: "Website", key: "WEB" });
    renderWithApp(<QuickAdd projectId={project.id} label="Add a task" />, {
      repositories: local,
    });
    expect(document.activeElement).not.toBe(screen.getByLabelText("Add a task"));
  });
});
