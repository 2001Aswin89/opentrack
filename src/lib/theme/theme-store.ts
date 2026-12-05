/**
 * External sources for the theme: the stored preference (localStorage, shared across tabs) and the
 * operating-system setting (prefers-color-scheme). Read through useSyncExternalStore so React
 * renders the server default during hydration and the real values right after.
 */

import { createStoredValue } from "../stored-value";

import {
  DARK_MEDIA_QUERY,
  DEFAULT_THEME_PREFERENCE,
  isThemePreference,
  THEME_STORAGE_KEY,
} from "./theme";

const preference = createStoredValue(
  THEME_STORAGE_KEY,
  isThemePreference,
  DEFAULT_THEME_PREFERENCE,
);

export const subscribePreference = preference.subscribe;
export const getPreference = preference.get;
export const getServerPreference = preference.getServer;
export const setPreference = preference.set;

export function subscribeSystemDark(listener: () => void): () => void {
  const media = window.matchMedia(DARK_MEDIA_QUERY);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

export function getSystemDark(): boolean {
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

export const getServerSystemDark = (): boolean => false;
