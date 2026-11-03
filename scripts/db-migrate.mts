/**
 * Applies the database migrations (LLD-backend 3.5): reads the settings, connects directly, and
 * runs the numbered files in migrations/ that have not run yet.
 *
 * Usage: npm run db:migrate   (set DATABASE_URL, or DATABASE_URL_MIGRATE, first)
 */
import { fileURLToPath } from "node:url";

import { loadDatabaseSettings } from "../src/server/config/database.ts";
import { runMigrations } from "../src/server/data/run-migrations.ts";

const settings = loadDatabaseSettings();
if (!settings.migrateUrl) {
  console.error("Set DATABASE_URL (or DATABASE_URL_MIGRATE) first. `npm run db:up` starts one.");
  process.exit(1);
}

console.log(
  await runMigrations(
    settings.migrateUrl,
    fileURLToPath(new URL("../migrations", import.meta.url)),
  ),
);
