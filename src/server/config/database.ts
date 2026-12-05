import * as z from "zod/mini";

/**
 * Database settings (LLD-backend 2, 3.5), read once and checked together: a bad value stops the
 * start with one message listing every problem.
 *
 * - `DATABASE_URL`: the address the app uses. Required wherever a database is used.
 * - `DATABASE_URL_MIGRATE`: a direct (not pooled) address for running migrations. Needed when
 *   `DB_POOLED` is true, because migrations use session-level locks that a pooler breaks.
 * - `DB_POOL_MAX`: connections per app process (1 to 100, default 10).
 * - `DB_POOLED`: true when `DATABASE_URL` points at PgBouncer in transaction mode.
 * - `IDLE_TX_TIMEOUT_MS`: Postgres ends a connection left idle inside a transaction after this
 *   long, so a stuck request cannot hold locks (default 30,000).
 */

const DEFAULT_POOL_MAX = 10;
const DEFAULT_IDLE_TX_TIMEOUT_MS = 30_000;

const PostgresUrl = (name: string) =>
  z
    .string()
    .check(
      z.regex(
        /^postgres(ql)?:\/\/\S+$/,
        `${name} must be a Postgres address such as postgres://user:password@localhost:5432/opentrack.`,
      ),
    );

const whole = (name: string, min: number, max: number) =>
  z.pipe(
    z.string(),
    z.transform((value, ctx) => {
      const number = Number(value);
      if (!Number.isInteger(number) || number < min || number > max) {
        ctx.issues.push({
          code: "custom",
          message: `${name} must be a whole number from ${min} to ${max}.`,
          input: value,
        });
        return z.NEVER;
      }
      return number;
    }),
  );

const truthy = (name: string) =>
  z.pipe(
    z.string(),
    z.transform((value, ctx) => {
      if (value === "true") return true;
      if (value === "false") return false;
      ctx.issues.push({ code: "custom", message: `${name} must be true or false.`, input: value });
      return z.NEVER;
    }),
  );

const DatabaseEnv = z.object({
  DATABASE_URL: z.optional(PostgresUrl("DATABASE_URL")),
  DATABASE_URL_MIGRATE: z.optional(PostgresUrl("DATABASE_URL_MIGRATE")),
  DB_POOL_MAX: z._default(whole("DB_POOL_MAX", 1, 100), DEFAULT_POOL_MAX),
  DB_POOLED: z._default(truthy("DB_POOLED"), false),
  IDLE_TX_TIMEOUT_MS: z._default(
    whole("IDLE_TX_TIMEOUT_MS", 1000, 3_600_000),
    DEFAULT_IDLE_TX_TIMEOUT_MS,
  ),
});

export type DatabaseSettings = {
  /** Undefined when no database is configured (the browser demo needs none). */
  url: string | undefined;
  /** A direct address for migrations: the migrate address, else the main one. */
  migrateUrl: string | undefined;
  poolMax: number;
  pooled: boolean;
  idleTransactionTimeoutMs: number;
};

type Env = Record<string, string | undefined>;

/** Reads and checks the settings; throws one message listing every invalid value. */
export function loadDatabaseSettings(env: Env = process.env): DatabaseSettings {
  // An empty variable means "not set", as shells and CI files often export empty values.
  const given = Object.fromEntries(
    Object.keys(DatabaseEnv.shape).flatMap((key) => (env[key] ? [[key, env[key]]] : [])),
  );
  const result = DatabaseEnv.safeParse(given);
  const problems = result.success ? [] : result.error.issues.map((issue) => issue.message);
  if (result.success) {
    const settings = result.data;
    if (settings.DB_POOLED && settings.DATABASE_URL && !settings.DATABASE_URL_MIGRATE) {
      problems.push(
        "DB_POOLED is true, so DATABASE_URL_MIGRATE must give a direct address for migrations.",
      );
    }
    if (problems.length === 0) {
      return {
        url: settings.DATABASE_URL,
        migrateUrl: settings.DATABASE_URL_MIGRATE ?? settings.DATABASE_URL,
        poolMax: settings.DB_POOL_MAX,
        pooled: settings.DB_POOLED,
        idleTransactionTimeoutMs: settings.IDLE_TX_TIMEOUT_MS,
      };
    }
  }
  throw new Error(`Invalid database settings:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
}
