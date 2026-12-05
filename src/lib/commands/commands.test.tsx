// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { CommandsProvider, useCommand, useCommandState } from "./commands";
import { shortcutsPreference } from "./shortcuts-preference";

function Screen() {
  const [runs, setRuns] = useState(0);
  const [others, setOthers] = useState<string[]>([]);
  useCommand("new-task", () => setRuns((n) => n + 1));
  const record = (name: string) => () => setOthers((list) => [...list, name]);
  useCommand("show-shortcuts", record("?"));
  useCommand("next-task", record("j"));
  useCommand("previous-task", record("k"));
  return (
    <>
      <p>runs: {runs}</p>
      <p>others: {others.join(" ")}</p>
      <input aria-label="Search" />
      <textarea aria-label="Notes" />
      <div role="menu" tabIndex={-1} aria-label="Menu" />
      <div role="dialog" aria-label="Plain dialog">
        <button type="button">Dialog button</button>
      </div>
      <button type="button">Plain button</button>
    </>
  );
}

function TopBar() {
  const newTask = useCommandState("new-task");
  return newTask.available ? (
    <button type="button" onClick={newTask.run}>
      New task
    </button>
  ) : null;
}

function App({ withScreen }: { withScreen: boolean }) {
  return (
    <CommandsProvider>
      <TopBar />
      {withScreen ? <Screen /> : null}
    </CommandsProvider>
  );
}

describe("shortcuts and commands", () => {
  afterEach(() => {
    cleanup();
    act(() => shortcutsPreference.set("on"));
  });

  it("S5-04 c runs New task when a screen offers it", async () => {
    const user = userEvent.setup();
    render(<App withScreen />);
    await user.click(screen.getByRole("button", { name: "Plain button" }));
    await user.keyboard("c");
    expect(screen.getByText("runs: 1")).toBeTruthy();
  });

  it("S9-03 ?, j and k run their commands, but never while typing", async () => {
    const user = userEvent.setup();
    render(<App withScreen />);
    await user.click(screen.getByRole("textbox", { name: "Search" }));
    await user.keyboard("?jk");
    await user.click(screen.getByRole("textbox", { name: "Notes" }));
    await user.keyboard("?jk");
    expect(screen.getByText("others:")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Plain button" }));
    await user.keyboard("?jk");
    expect(screen.getByText("others: ? j k")).toBeTruthy();
  });

  it("S5-10 never fires while typing or inside a menu, or with a modifier", async () => {
    const user = userEvent.setup();
    render(<App withScreen />);
    await user.type(screen.getByLabelText("Search"), "c");
    await user.type(screen.getByLabelText("Notes"), "c");
    screen.getByRole("menu").focus();
    await user.keyboard("c");
    await user.click(screen.getByRole("button", { name: "Dialog button" }));
    await user.keyboard("c");
    await user.click(screen.getByRole("button", { name: "Plain button" }));
    await user.keyboard("{Control>}c{/Control}");
    expect(screen.getByText("runs: 0")).toBeTruthy();
  });

  it("S5-11 does nothing when shortcuts are turned off", async () => {
    const user = userEvent.setup();
    act(() => shortcutsPreference.set("off"));
    render(<App withScreen />);
    await user.click(screen.getByRole("button", { name: "Plain button" }));
    await user.keyboard("c");
    expect(screen.getByText("runs: 0")).toBeTruthy();
  });

  it("S5-15 the top bar offers New task only while a screen provides it", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<App withScreen={false} />);
    expect(screen.queryByRole("button", { name: "New task" })).toBeNull();
    rerender(<App withScreen />);
    await user.click(screen.getByRole("button", { name: "New task" }));
    expect(screen.getByText("runs: 1")).toBeTruthy();
  });
});
