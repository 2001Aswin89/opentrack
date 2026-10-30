import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * The migration runner (LLD-backend 3.5). Migrations are the numbered `.sql` files in
 * `migrations/` (the `rls/` folder is not read). Each runs in its own transaction, in name
 * order, once; a lock keeps replicas that start together from running them twice.
 *
 * It needs a direct connection: the lock is session-level, which a transaction pooler breaks.
 */

/** The part of a database connection the runner uses (a `pg` client satisfies it). */
export interface Connection {
  query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}

export type Migration = { name: string; sql: string };

/** Arbitrary and fixed: every runner of this app asks for the same lock. */
const MIGRATION_LOCK_ID = 727274;

export class MigrationError extends Error {
  // A plain field, not a constructor parameter property: `npm run db:migrate` runs this file
  // with Node's own TypeScript support, which does not allow those.
  readonly migration: string;

  constructor(migration: string, message: string, options?: ErrorOptions) {
    super(`Migration ${migration}: ${message}`, options);
    this.name = "MigrationError";
    this.migration = migration;
  }
}

/** The `.sql` files directly in `dir`, in name order. */
export async function readMigrations(dir: string): Promise<Migration[]> {
  const names = (await readdir(dir)).filter((name) => name.endsWith(".sql")).sort();
  return Promise.all(
    names.map(async (name) => ({ name, sql: await readFile(join(dir, name), "utf8") })),
  );
}

const checksum = (sql: string) => createHash("sha256").update(sql).digest("hex");

/** Applies the migrations not applied yet; returns the names it applied, in order. */
export async function migrate(connection: Connection, migrations: Migration[]): Promise<string[]> {
  await connection.query("select pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
  try {
    await connection.query(`
      create table if not exists schema_migration (
        name       text primary key,
        checksum   text not null,
        applied_at timestamptz not null default now()
      )`);
    const done = new Map(
      (await connection.query("select name, checksum from schema_migration")).rows.map((row) => [
        String(row.name),
        String(row.checksum),
      ]),
    );
    const applied: string[] = [];
    for (const migration of migrations) {
      const sum = checksum(migration.sql);
      const before = done.get(migration.name);
      if (before !== undefined) {
        // An applied file must not change: the database would no longer match the code.
        if (before !== sum) {
          throw new MigrationError(migration.name, "was changed after it was applied.");
        }
        continue;
      }
      try {
        await connection.query("begin");
        await connection.query(migration.sql);
        await connection.query("insert into schema_migration (name, checksum) values ($1, $2)", [
          migration.name,
          sum,
        ]);
        await connection.query("commit");
      } catch (cause) {
        await connection.query("rollback").catch(() => undefined);
        const reason = cause instanceof Error ? cause.message : String(cause);
        throw new MigrationError(migration.name, `failed (${reason}). Nothing it did was kept.`, {
          cause,
        });
      }
      applied.push(migration.name);
    }
    return applied;
  } finally {
    await connection.query("select pg_advisory_unlock($1)", [MIGRATION_LOCK_ID]);
  }
}
