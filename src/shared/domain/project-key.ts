/**
 * Project keys prefix task numbers ("WEB-12"). Rules shared by the server and the in-browser
 * demo store (HLD section 4.2, rule 4).
 */

export const PROJECT_KEY_MIN_LENGTH = 2;
export const PROJECT_KEY_MAX_LENGTH = 10;
export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/;

const FALLBACK_KEY = "PRJ";
const SUGGESTED_LENGTH = 3;

export function isProjectKey(value: string): boolean {
  return PROJECT_KEY_PATTERN.test(value);
}

export function normalizeProjectKey(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, PROJECT_KEY_MAX_LENGTH);
}

function baseKey(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);

  const candidate =
    words.length >= 2
      ? words
          .slice(0, 4)
          .map((word) => word[0])
          .join("")
      : (words[0] ?? "").slice(0, SUGGESTED_LENGTH);

  const key = normalizeProjectKey(candidate).replace(/^[0-9]+/, "");
  return key.length >= PROJECT_KEY_MIN_LENGTH ? key : FALLBACK_KEY;
}

/** Suggests a free key from a project name: "Malabar Bakes website" -> "MBW". */
export function suggestProjectKey(name: string, taken: readonly string[] = []): string {
  const base = baseKey(name);
  const used = new Set(taken.map((key) => key.toUpperCase()));
  if (!used.has(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = String(n);
    const key = base.slice(0, PROJECT_KEY_MAX_LENGTH - suffix.length) + suffix;
    if (!used.has(key)) return key;
  }
}
