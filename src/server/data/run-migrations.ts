import { connectDirect } from "./client.ts";
import { migrate, readMigrations } from "./migrate.ts";

/**
 * Applies the migrations in `dir` that have not run yet, over a direct connection (LLD-backend
 * 3.5), and says what it did in one line. Used by `npm run db:migrate` and by the container's
 * start. This file imports no path aliases (it runs under plain Node).
 */
export async function runMigrations(url: string, dir: string): Promise<string> {
  const migrations = await readMigrations(dir);
  const client = await connectDirect(url);
  try {
    const applied = await migrate(client, migrations);
    return applied.length === 0
      ? `Database is up to date (${migrations.length} migrations).`
      : `Applied ${applied.length}: ${applied.join(", ")}.`;
  } finally {
    await client.end();
  }
}
