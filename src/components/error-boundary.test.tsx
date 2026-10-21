// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ErrorBoundary } from "./error-boundary";

let broken = true;
function Screen() {
  if (broken) throw new Error("Cannot read properties of undefined");
  return <p>The screen</p>;
}

describe("S7-13 error boundary", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows a recovery message with Try again instead of a blank page, and recovers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onReset = vi.fn();
    render(
      <ErrorBoundary onReset={onReset}>
        <Screen />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "This page ran into a problem" })).toBeTruthy();
    expect(screen.getByText("Cannot read properties of undefined")).toBeTruthy();

    broken = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(onReset).toHaveBeenCalled();
    expect(screen.getByText("The screen")).toBeTruthy();
  });

  it("clears the message when the reset key changes (another page), and keeps the screen otherwise", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    broken = true;
    const { rerender } = render(
      <ErrorBoundary resetKey="/projects">
        <Screen />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("heading", { name: "This page ran into a problem" })).toBeTruthy();

    broken = false;
    rerender(
      <ErrorBoundary resetKey="/settings">
        <Screen />
      </ErrorBoundary>,
    );
    expect(screen.getByText("The screen")).toBeTruthy();

    // Without an error, a new key does not remount the screen.
    const shown = screen.getByText("The screen");
    rerender(
      <ErrorBoundary resetKey="/projects">
        <Screen />
      </ErrorBoundary>,
    );
    expect(screen.getByText("The screen")).toBe(shown);
  });
});
