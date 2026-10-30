/**
 * Server settings beyond the database (LLD-backend 2).
 *
 * - `TRUST_PROXY`: true when the app runs behind a reverse proxy that sets `x-forwarded-host`.
 *   Only then is that header believed, for the same-site check on requests that change things.
 */

export type ServerSettings = { trustProxy: boolean };

type Env = Record<string, string | undefined>;

export function loadServerSettings(env: Env = process.env): ServerSettings {
  const raw = env.TRUST_PROXY;
  if (raw === undefined || raw === "" || raw === "false") return { trustProxy: false };
  if (raw === "true") return { trustProxy: true };
  throw new Error("Invalid server settings:\n  - TRUST_PROXY must be true or false.");
}
