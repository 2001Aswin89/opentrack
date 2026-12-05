/**
 * Applies the database migrations (LLD-backend 3.5): reads the settings, connects directly, and
 * runs the numbered files in migrations/ that have not run yet.
 *
 * Usage: npm run db:migrate   (set DATABASE_URL, or DATABASE_URL_MIGRATE, first)
 */
import { fileURLToPath } from "node:url";

import { loadDatabaseSettings } from "../src/server/config/database.ts";
import { connectDirect } from "../src/server/data/client.ts";
import { migrate, readMigrations } from "../src/server/data/migrate.ts";

const settings = loadDatabaseSettings();
if (!settings.migrateUrl) {
  console.error("Set DATABASE_URL (or DATABASE_URL_MIGRATE) first. `npm run db:up` starts one.");
  process.exit(1);
}

const migrations = await readMigrations(fileURLToPath(new URL("../migrations", import.meta.url)));
const client = await connectDirect(settings.migrateUrl);
try {
  const applied = await migrate(client, migrations);
  console.log(
    applied.length === 0
      ? `Database is up to date (${migrations.length} migrations).`
      : `Applied ${applied.length}: ${applied.join(", ")}.`,
  );
} finally {
  await client.end();
}
