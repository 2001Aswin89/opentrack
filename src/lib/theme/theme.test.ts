import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

import { isThemePreference, resolveTheme, THEME_STORAGE_KEY, themeBootstrapScript } from "./theme";

describe("theme preference", () => {
  it("accepts only known preferences", () => {
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("sepia")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it("resolves system to the operating-system setting", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
});

/** Runs the bootstrap script against a fake browser and reports whether `.dark` was set. */
function runBootstrap(options: {
  stored: string | null;
  systemDark: boolean;
  storageThrows?: boolean;
}): boolean {
  const classes = new Set<string>();
  const context = {
    localStorage: {
      getItem: (key: string) => {
        if (options.storageThrows) throw new Error("SecurityError");
        return key === THEME_STORAGE_KEY ? options.stored : null;
      },
    },
    window: { matchMedia: () => ({ matches: options.systemDark }) },
    document: {
      documentElement: {
        classList: {
          toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
        },
      },
    },
  };
  runInNewContext(themeBootstrapScript(), context);
  return classes.has("dark");
}

describe("theme bootstrap script", () => {
  it("applies a stored dark or light preference regardless of the system", () => {
    expect(runBootstrap({ stored: "dark", systemDark: false })).toBe(true);
    expect(runBootstrap({ stored: "light", systemDark: true })).toBe(false);
  });

  it("follows the system when nothing valid is stored", () => {
    expect(runBootstrap({ stored: null, systemDark: true })).toBe(true);
    expect(runBootstrap({ stored: "sepia", systemDark: false })).toBe(false);
  });

  it("never throws when storage is blocked", () => {
    expect(() =>
      runBootstrap({ stored: null, systemDark: true, storageThrows: true }),
    ).not.toThrow();
  });
});
