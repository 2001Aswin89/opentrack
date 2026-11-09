/**
 * Rate limit settings (LLD-backend 5.4). 0 turns a limit off.
 *
 * - `RATE_LIMIT_READ_PER_MIN` (default 600), per person
 * - `RATE_LIMIT_WRITE_PER_MIN` (default 120), per person
 * - `RATE_LIMIT_EXPORT_PER_MIN` (default 1), per workspace: an export reads everything
 * - `RATE_LIMIT_SIGN_IN_PER_10MIN` (default 10): tries at signing in or setting up, per email
 *   (and per address behind a trusted proxy); each address gets five times as many across all
 *   emails, against password spraying (TEST-PLAN S58-07)
 */

export type RateLimitSettings = {
  readPerMinute: number;
  writePerMinute: number;
  exportPerMinute: number;
  signInPerTenMinutes: number;
};

type Env = Record<string, string | undefined>;

const DEFAULTS = {
  RATE_LIMIT_READ_PER_MIN: 600,
  RATE_LIMIT_WRITE_PER_MIN: 120,
  RATE_LIMIT_EXPORT_PER_MIN: 1,
  RATE_LIMIT_SIGN_IN_PER_10MIN: 10,
};

export function loadRateLimitSettings(env: Env = process.env): RateLimitSettings {
  const problems: string[] = [];
  const read = (name: keyof typeof DEFAULTS) => {
    const raw = env[name];
    if (raw === undefined || raw === "") return DEFAULTS[name];
    if (!/^\d+$/.test(raw) || Number(raw) > 1_000_000) {
      problems.push(`${name} must be a whole number from 0 to 1000000.`);
      return DEFAULTS[name];
    }
    return Number(raw);
  };
  const settings = {
    readPerMinute: read("RATE_LIMIT_READ_PER_MIN"),
    writePerMinute: read("RATE_LIMIT_WRITE_PER_MIN"),
    exportPerMinute: read("RATE_LIMIT_EXPORT_PER_MIN"),
    signInPerTenMinutes: read("RATE_LIMIT_SIGN_IN_PER_10MIN"),
  };
  if (problems.length > 0) {
    throw new Error(`Invalid rate limit settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
