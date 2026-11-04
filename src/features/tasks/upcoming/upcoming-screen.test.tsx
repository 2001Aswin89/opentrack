// @vitest-environment jsdom
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { setupLocal } from "@/client/local/testing";
import { AppError } from "@/shared/errors";
import { renderWithApp } from "@/test/render-with-app";

import { UpcomingScreen } from "./upcoming-screen";

/** Ticking a task done in Upcoming (docs/TEST-PLAN.md S51-01): a failed save. */

afterEach(cleanup);

describe("S51-01 a failed save keeps the task and says so", () => {
  it("unticks the row and shows the error", async () => {
    const local = setupLocal({ seed: "sample" });
    const repositories = {
      ...local,
      tasks: {
        ...local.tasks,
        move: async () => {
          throw new AppError("internal_error", "The server is down");
        },
      },
    };
    renderWithApp(<UpcomingScreen />, { repositories, route: { name: "upcoming" } });
    const box = (await screen.findAllByRole("checkbox", { name: /^Mark .* done/ }))[0]!;
    await userEvent.click(box);
    await waitFor(() => expect((box as HTMLInputElement).checked).toBe(false));
    expect(await screen.findByText("Something went wrong. Try again.")).toBeTruthy();
  });
});
