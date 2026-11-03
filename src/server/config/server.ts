/**
 * Server settings beyond the database (LLD-backend 2).
 *
 * - `TRUST_PROXY`: true when the app runs behind a reverse proxy that sets `x-forwarded-host`.
 *   Only then is that header believed, for the same-site check on requests that change things.
 * - `MIGRATE_ON_BOOT`: false when migrations run separately (`npm run db:migrate`, or a release
 *   job); by default the container applies them before it starts serving (default true).
 */

export type ServerSettings = { trustProxy: boolean; migrateOnBoot: boolean };

type Env = Record<string, string | undefined>;

export function loadServerSettings(env: Env = process.env): ServerSettings {
  const problems: string[] = [];
  const flag = (name: string, fallback: boolean): boolean => {
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;
    if (raw === "true") return true;
    if (raw === "false") return false;
    problems.push(`${name} must be true or false.`);
    return fallback;
  };
  const settings = {
    trustProxy: flag("TRUST_PROXY", false),
    migrateOnBoot: flag("MIGRATE_ON_BOOT", true),
  };
  if (problems.length > 0) {
    throw new Error(`Invalid server settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
