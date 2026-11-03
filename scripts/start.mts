/**
 * How the container starts (LLD-backend 10.1, HLD 7): check the settings, apply any new
 * migrations over a direct connection (unless MIGRATE_ON_BOOT=false), then hand over to the
 * Next.js standalone server, which listens on PORT (default 3000). A missing or bad setting stops
 * the start with one plain message instead of a server that fails on its first request.
 *
 * In the image this file sits in /app/scripts next to /app/server.js.
 */
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

import { loadDatabaseSettings } from "../src/server/config/database.ts";
import { loadServerSettings } from "../src/server/config/server.ts";
import { runMigrations } from "../src/server/data/run-migrations.ts";

const fail = (message: string) => {
  console.error(message);
  process.exit(1);
};

let database;
let server;
try {
  database = loadDatabaseSettings();
  server = loadServerSettings();
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
if (!database?.url) fail("DATABASE_URL is not set: give the address of the Postgres database.");

if (server?.migrateOnBoot && database?.migrateUrl) {
  try {
    console.log(
      await runMigrations(
        database.migrateUrl,
        fileURLToPath(new URL("../migrations", import.meta.url)),
      ),
    );
  } catch (error) {
    fail(`Could not apply migrations: ${error instanceof Error ? error.message : String(error)}`);
  }
}

const entry = fileURLToPath(new URL("../server.js", import.meta.url));
if (!existsSync(entry)) fail(`No server at ${entry}: build with OPENTRACK_STANDALONE=1 first.`);
await import(pathToFileURL(entry).href);
