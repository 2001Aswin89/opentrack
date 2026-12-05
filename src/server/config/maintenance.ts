/**
 * Maintenance settings (LLD-backend 2, 8).
 *
 * - `MAINTENANCE_ENABLED`: false to run `maintenance:run` from cron instead (default true).
 * - `MAINTENANCE_INTERVAL_MIN`: minutes between runs (1 to 1440, default 15).
 * - `SOFT_DELETE_RETENTION_DAYS`: how long a deleted task can be restored before it is purged
 *   for good (1 to 3650, default 30).
 * - `ACTIVITY_RETENTION_DAYS`: history older than this is pruned; 0 keeps it all (0 to 36500,
 *   default 0).
 *
 * The batch size, time budget and key length are tuning values, not operator settings.
 */

export type MaintenanceSettings = {
  enabled: boolean;
  intervalMinutes: number;
  softDeleteRetentionDays: number;
  /** 0 keeps all history. */
  activityRetentionDays: number;
  /** Rows (or columns) handled by one statement. */
  batchSize: number;
  /** A run stops starting new batches after this long, and the next run carries on. */
  budgetMs: number;
  /** A position key longer than this makes its column due for re-keying. */
  longKeyLength: number;
};

type Env = Record<string, string | undefined>;

const TUNING = { batchSize: 500, budgetMs: 20_000, longKeyLength: 12 };

const NUMBERS = {
  MAINTENANCE_INTERVAL_MIN: { fallback: 15, min: 1, max: 1440 },
  SOFT_DELETE_RETENTION_DAYS: { fallback: 30, min: 1, max: 3650 },
  ACTIVITY_RETENTION_DAYS: { fallback: 0, min: 0, max: 36_500 },
} as const;

export function loadMaintenanceSettings(env: Env = process.env): MaintenanceSettings {
  const problems: string[] = [];

  const flag = env.MAINTENANCE_ENABLED;
  if (flag !== undefined && flag !== "" && flag !== "true" && flag !== "false") {
    problems.push("MAINTENANCE_ENABLED must be true or false.");
  }

  const read = (name: keyof typeof NUMBERS) => {
    const { fallback, min, max } = NUMBERS[name];
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;
    if (!/^\d+$/.test(raw) || Number(raw) < min || Number(raw) > max) {
      problems.push(`${name} must be a whole number from ${min} to ${max}.`);
      return fallback;
    }
    return Number(raw);
  };
  const settings: MaintenanceSettings = {
    enabled: flag !== "false",
    intervalMinutes: read("MAINTENANCE_INTERVAL_MIN"),
    softDeleteRetentionDays: read("SOFT_DELETE_RETENTION_DAYS"),
    activityRetentionDays: read("ACTIVITY_RETENTION_DAYS"),
    ...TUNING,
  };
  if (problems.length > 0) {
    throw new Error(`Invalid maintenance settings:\n  - ${problems.join("\n  - ")}`);
  }
  return settings;
}
