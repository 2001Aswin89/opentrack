/**
 * External sources for the theme: the stored preference (localStorage, shared across tabs) and the
 * operating-system setting (prefers-color-scheme). Read through useSyncExternalStore so React
 * renders the server default during hydration and the real values right after.
 */

import {
  DARK_MEDIA_QUERY,
  DEFAULT_THEME_PREFERENCE,
  isThemePreference,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from "./theme";

const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function subscribePreference(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function getPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemePreference(stored) ? stored : DEFAULT_THEME_PREFERENCE;
  } catch {
    return memoryPreference;
  }
}

/** Used when storage is blocked, so the choice still applies until the page closes. */
let memoryPreference: ThemePreference = DEFAULT_THEME_PREFERENCE;

export function setPreference(preference: ThemePreference): void {
  memoryPreference = preference;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Storage blocked: memoryPreference carries the choice.
  }
  notify();
}

export function subscribeSystemDark(listener: () => void): () => void {
  const media = window.matchMedia(DARK_MEDIA_QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function getSystemDark(): boolean {
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

export const getServerPreference = (): ThemePreference => DEFAULT_THEME_PREFERENCE;
export const getServerSystemDark = (): boolean => false;
