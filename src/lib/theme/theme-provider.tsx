"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { DARK_CLASS, resolveTheme, type ResolvedTheme, type ThemePreference } from "./theme";
import {
  getPreference,
  getServerPreference,
  getServerSystemDark,
  getSystemDark,
  setPreference,
  subscribePreference,
  subscribeSystemDark,
} from "./theme-store";

type ThemeContextValue = {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const noSubscription = () => () => {};

/** False while hydrating (server values), true afterwards (real values). */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}

/** Keeps the browser chrome (address bar on phones) in the page colour, read from the tokens. */
function syncThemeColorMeta() {
  const canvas = getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim();
  if (!canvas) return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
  }
  meta.content = canvas;
}

/**
 * Owns the theme on the client. The inline bootstrap script applies it before the first paint.
 * This provider re-applies it after hydration (React Strict Mode resets <html> attributes on its
 * development remount), follows operating-system changes and other tabs, and keeps
 * <meta name="theme-color"> in sync.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useSyncExternalStore(subscribePreference, getPreference, getServerPreference);
  const systemDark = useSyncExternalStore(subscribeSystemDark, getSystemDark, getServerSystemDark);
  const hydrated = useHydrated();
  const resolved = resolveTheme(preference, systemDark);

  useLayoutEffect(() => {
    if (!hydrated) return; // keep what the bootstrap script applied until real values are known
    document.documentElement.classList.toggle(DARK_CLASS, resolved === "dark");
    syncThemeColorMeta();
  }, [hydrated, resolved]);

  const value = useMemo(() => ({ preference, resolved, setPreference }), [preference, resolved]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used inside a ThemeProvider");
  return theme;
}
