// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { setupLocal } from "@/client/local/testing";
import type { Repositories } from "@/client/repositories";
import { parseListState } from "@/lib/nav/list-state";
import { renderWithApp } from "@/test/render-with-app";

import { TaskBoard } from "./task-board";

function polyfillMatchMedia() {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

async function setup(failMoves: { count: number }) {
  polyfillMatchMedia();
  const local = setupLocal();
  const project = await local.projects.create({ name: "Website", key: "WEB" });
  await local.tasks.create({ projectId: project.id, title: "Send the invoice" });
  const withStatuses = await local.projects.get("WEB");
  const repositories: Repositories = {
    ...local,
    tasks: {
      ...local.tasks,
      move: async (id, input) => {
        if (failMoves.count > 0) {
          failMoves.count -= 1;
          throw new Error("offline");
        }
        return local.tasks.move(id, input);
      },
    },
  };
  renderWithApp(
    <TaskBoard project={withStatuses} view="board" state={parseListState(new URLSearchParams())} />,
    { repositories, route: { name: "project", key: "WEB", view: "board" } },
  );
  await screen.findByRole("link", { name: /^WEB-1,/ });
  return { local, user: userEvent.setup() };
}

const column = (name: RegExp) => screen.getByRole("region", { name });

describe("board moves", () => {
  afterEach(() => cleanup());

  it("S6-08 a failed move puts the card back and offers Retry, which moves it", async () => {
    const failMoves = { count: 1 };
    const { local, user } = await setup(failMoves);
    await user.click(screen.getByRole("button", { name: "More actions for WEB-1" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Done" }));

    // Back in its column once the save fails, with a notification that offers Retry.
    const retry = await screen.findByRole("button", { name: "Try again" });
    await waitFor(() =>
      expect(within(column(/^Backlog/)).queryByRole("link", { name: /^WEB-1,/ })).not.toBeNull(),
    );
    expect((await local.tasks.getByKey("WEB-1")).statusId).toBe(
      (await local.projects.get("WEB")).statuses[0]?.id,
    );

    await user.click(retry);
    await waitFor(() =>
      expect(within(column(/^Done/)).queryByRole("link", { name: /^WEB-1,/ })).not.toBeNull(),
    );
    const done = (await local.projects.get("WEB")).statuses[3]?.id;
    expect((await local.tasks.getByKey("WEB-1")).statusId).toBe(done);
  });
});
