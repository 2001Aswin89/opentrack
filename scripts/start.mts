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

import { announceSetupToken } from "../src/server/auth/announce.ts";
import { loadDatabaseSettings } from "../src/server/config/database.ts";
import { createPool } from "../src/server/data/client.ts";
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

// A new instance's setup token, printed before the server starts so it is near the top of the log.
if (database?.url) {
  const pool = createPool(database);
  try {
    await announceSetupToken(pool, { configured: server?.setupToken, log: console.log });
  } catch (error) {
    // The server prints it on its first request instead, or says why setup cannot start.
    console.error(
      `Could not prepare first-run setup yet: ${error instanceof Error ? error.message : error}`,
    );
  } finally {
    await pool.end();
  }
}

const entry = fileURLToPath(new URL("../server.js", import.meta.url));
if (!existsSync(entry)) fail(`No server at ${entry}: build with OPENTRACK_STANDALONE=1 first.`);
await import(pathToFileURL(entry).href);
