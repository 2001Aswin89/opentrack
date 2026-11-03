/**
 * Rate limit settings (LLD-backend 5.4), per person per minute. 0 turns a limit off.
 *
 * - `RATE_LIMIT_READ_PER_MIN` (default 600)
 * - `RATE_LIMIT_WRITE_PER_MIN` (default 120)
 * - `RATE_LIMIT_EXPORT_PER_MIN` (default 1), per workspace: an export reads everything
 */

export type RateLimitSettings = {
  readPerMinute: number;
  writePerMinute: number;
  exportPerMinute: number;
};

type Env = Record<string, string | undefined>;

const DEFAULTS = {
  RATE_LIMIT_READ_PER_MIN: 600,
  RATE_LIMIT_WRITE_PER_MIN: 120,
  RATE_LIMIT_EXPORT_PER_MIN: 1,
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
  };
  if (problems.length > 0) {
    throw new Error(`Invalid rate limit settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
