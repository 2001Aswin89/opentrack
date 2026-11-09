import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Random tokens for sessions and first-run setup (ADR 0009). The browser or the operator holds
 * the token; the database holds only its SHA-256, so a copy of the database signs no one in. A
 * token has 256 random bits, so a fast hash is enough (no salt or stretching is needed).
 *
 * This file imports no path aliases (the command line uses it).
 */

/** 32 random bytes as base64url: 43 characters. */
export const newToken = (): string => randomBytes(32).toString("base64url");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token, "utf8").digest("hex");

/** Whether two strings are equal, in a time that does not depend on where they differ. */
export function sameSecret(given: string, expected: string): boolean {
  const a = createHash("sha256").update(given, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}
