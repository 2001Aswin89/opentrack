/**
 * Theme preference (docs/DESIGN.md section 3.7): System (default), Light or Dark.
 * The resolved theme is applied as the `.dark` class on <html>; every colour then comes from the
 * matching block in src/theme/tokens.css.
 */

export const THEME_PREFERENCES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "plotstead.theme";
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";
export const DARK_CLASS = "dark";
export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value);
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

/**
 * The inline script that applies the theme while the HTML is parsed, before the first paint
 * (node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md).
 * It must stay self-contained ES5: it runs before any bundle loads.
 */
export function themeBootstrapScript(): string {
  const key = JSON.stringify(THEME_STORAGE_KEY);
  const query = JSON.stringify(DARK_MEDIA_QUERY);
  const darkClass = JSON.stringify(DARK_CLASS);
  return (
    `(function(){try{` +
    `var p=localStorage.getItem(${key});` +
    `if(p!=="light"&&p!=="dark")p="system";` +
    `var d=p==="dark"||(p==="system"&&window.matchMedia(${query}).matches);` +
    `document.documentElement.classList.toggle(${darkClass},d);` +
    `}catch(e){}})()`
  );
}
