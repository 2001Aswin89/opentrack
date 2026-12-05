"use client";

import { useSyncExternalStore } from "react";

import { createStoredValue } from "../stored-value";

/**
 * Single-key shortcuts can be turned off (WCAG 2.1.4, DESIGN.md 11). Remembered in this browser.
 */

const SHORTCUTS_STORAGE_KEY = "opentrack.shortcuts";
const STATES = ["on", "off"] as const;
type ShortcutsState = (typeof STATES)[number];

const isState = (value: unknown): value is ShortcutsState =>
  (STATES as readonly unknown[]).includes(value);

export const shortcutsPreference = createStoredValue(SHORTCUTS_STORAGE_KEY, isState, "on");

export function useShortcutsEnabled(): [boolean, (enabled: boolean) => void] {
  const state = useSyncExternalStore(
    shortcutsPreference.subscribe,
    shortcutsPreference.get,
    shortcutsPreference.getServer,
  );
  return [state === "on", (enabled) => shortcutsPreference.set(enabled ? "on" : "off")];
}
