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
 * - `INVITE_TTL_HOURS`: how long an invite link works, 1 to 720 hours (default 168, a week).
 */

// No imports: the start script reads this file under plain Node.
const INVITE_TTL_HOURS_DEFAULT = 168;
const INVITE_TTL_HOURS_MAX = 720;

export type ServerSettings = {
  trustProxy: boolean;
  migrateOnBoot: boolean;
  setupToken: string | undefined;
  inviteTtlHours: number;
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
  const rawTtl = env.INVITE_TTL_HOURS?.trim();
  let inviteTtlHours = INVITE_TTL_HOURS_DEFAULT;
  if (rawTtl) {
    const hours = Number(rawTtl);
    if (/^\d+$/.test(rawTtl) && hours >= 1 && hours <= INVITE_TTL_HOURS_MAX) inviteTtlHours = hours;
    else
      problems.push(`INVITE_TTL_HOURS must be a whole number from 1 to ${INVITE_TTL_HOURS_MAX}.`);
  }
  const settings = {
    trustProxy: flag("TRUST_PROXY", false),
    migrateOnBoot: flag("MIGRATE_ON_BOOT", true),
    setupToken,
    inviteTtlHours,
  };
  if (problems.length > 0) {
    throw new Error(`Invalid server settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
