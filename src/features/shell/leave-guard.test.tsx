// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { useNavigation } from "@/lib/nav/context";
import type { Navigation } from "@/lib/nav/navigation";

import { LeaveGuardProvider, useLeaveGuard } from "./leave-guard";

function fakeNavigation(): Navigation {
  return {
    ready: true,
    route: { name: "project-settings", key: "WEB" },
    search: new URLSearchParams(),
    href: () => "#",
    navigate: vi.fn(),
  };
}

function SettingsForm() {
  const [name, setName] = useState("Website");
  useLeaveGuard(name !== "Website");
  const navigation = useNavigation();
  return (
    <>
      <input aria-label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      <button type="button" onClick={() => setName("Website")}>
        Save
      </button>
      <button type="button" onClick={() => navigation.navigate({ name: "home" })}>
        All projects
      </button>
      <button
        type="button"
        onClick={() =>
          navigation.navigate(
            { name: "project-settings", key: "WEB" },
            { replace: true, search: { tab: "x" } },
          )
        }
      >
        Same page
      </button>
    </>
  );
}

function setup() {
  const navigation = fakeNavigation();
  render(
    <LeaveGuardProvider navigation={navigation}>
      <SettingsForm />
    </LeaveGuardProvider>,
  );
  return { navigation, user: userEvent.setup() };
}

describe("S9-07 leaving a page with unsaved edits", () => {
  afterEach(cleanup);

  it("goes straight away when nothing changed", async () => {
    const { navigation, user } = setup();
    await user.click(screen.getByRole("button", { name: "All projects" }));
    expect(navigation.navigate).toHaveBeenCalledWith({ name: "home" }, undefined);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks first; Stay keeps the edits, Leave goes", async () => {
    const { navigation, user } = setup();
    await user.type(screen.getByRole("textbox", { name: "Name" }), " shop");
    await user.click(screen.getByRole("button", { name: "All projects" }));
    expect(screen.getByRole("alertdialog", { name: "Leave without saving?" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Stay" }));
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveProperty("value", "Website shop");

    await user.click(screen.getByRole("button", { name: "All projects" }));
    await user.click(screen.getByRole("button", { name: "Leave without saving" }));
    expect(navigation.navigate).toHaveBeenCalledWith({ name: "home" }, undefined);
  });

  it("does not ask after saving, or for changes that stay on the page", async () => {
    const { navigation, user } = setup();
    await user.type(screen.getByRole("textbox", { name: "Name" }), " shop");
    await user.click(screen.getByRole("button", { name: "Same page" }));
    expect(navigation.navigate).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await user.click(screen.getByRole("button", { name: "All projects" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledTimes(2);
  });

  it("closing the tab with edits gets the browser's question", async () => {
    const { user } = setup();
    const unload = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(unload()).toBe(false);
    await user.type(screen.getByRole("textbox", { name: "Name" }), " shop");
    expect(unload()).toBe(true);
  });
});
