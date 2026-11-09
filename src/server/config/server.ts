/**
 * Server settings beyond the database (LLD-backend 2).
 *
 * - `TRUST_PROXY`: true when the app runs behind a reverse proxy that sets `x-forwarded-host`,
 *   `x-forwarded-proto` and `x-forwarded-for`. Only then are those headers believed: for the
 *   same-site check, the Secure flag on the session cookie and the address sign-in limits use.
 * - `MIGRATE_ON_BOOT`: false when migrations run separately (`npm run db:migrate`, or a release
 *   job); by default the container applies them before it starts serving (default true).
 * - `SETUP_TOKEN`: the token first-run setup asks for (at least 16 characters). Optional: without
 *   it the app makes one at start and prints it once (TEST-PLAN S58-03).
 */

export type ServerSettings = {
  trustProxy: boolean;
  migrateOnBoot: boolean;
  setupToken: string | undefined;
};

type Env = Record<string, string | undefined>;

export const SETUP_TOKEN_MIN_LENGTH = 16;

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
  const setupToken = env.SETUP_TOKEN?.trim() || undefined;
  if (setupToken !== undefined && setupToken.length < SETUP_TOKEN_MIN_LENGTH) {
    problems.push(`SETUP_TOKEN must be at least ${SETUP_TOKEN_MIN_LENGTH} characters.`);
  }
  const settings = {
    trustProxy: flag("TRUST_PROXY", false),
    migrateOnBoot: flag("MIGRATE_ON_BOOT", true),
    setupToken,
  };
  if (problems.length > 0) {
    throw new Error(`Invalid server settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
