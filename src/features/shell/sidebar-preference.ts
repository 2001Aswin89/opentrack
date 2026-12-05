"use client";

import { useSyncExternalStore } from "react";

import { createStoredValue } from "@/lib/stored-value";

/** Whether the desktop sidebar is shown, remembered in this browser (LLD-frontend 4.1). */

const SIDEBAR_STORAGE_KEY = "opentrack.sidebar";
const SIDEBAR_STATES = ["open", "closed"] as const;
type SidebarState = (typeof SIDEBAR_STATES)[number];

const isSidebarState = (value: unknown): value is SidebarState =>
  (SIDEBAR_STATES as readonly unknown[]).includes(value);

const sidebar = createStoredValue(SIDEBAR_STORAGE_KEY, isSidebarState, "open");

export function useSidebarOpen(): [boolean, (open: boolean) => void] {
  const state = useSyncExternalStore(sidebar.subscribe, sidebar.get, sidebar.getServer);
  return [state === "open", (open) => sidebar.set(open ? "open" : "closed")];
}
