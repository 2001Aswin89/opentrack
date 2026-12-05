import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { connectDirect } from "../client";
import { migrate, readMigrations } from "../migrate";

/**
 * Makes `pm_test_<random>` for the run, migrates it, tells the tests its address through
 * `TEST_DATABASE_URL_RUN`, and drops it at the end (LLD-backend 10.4).
 */

const DEFAULT_ADMIN_URL = "postgres://opentrack:opentrack@localhost:5432/postgres";
const MIGRATIONS_DIR = fileURLToPath(new URL("../../../../migrations", import.meta.url));

export const RUN_URL_VARIABLE = "TEST_DATABASE_URL_RUN";

export default async function setup() {
  const adminUrl = process.env.TEST_DATABASE_URL || DEFAULT_ADMIN_URL;
  const name = `pm_test_${randomBytes(6).toString("hex")}`;
  const runUrl = new URL(adminUrl);
  runUrl.pathname = `/${name}`;

  let admin;
  try {
    admin = await connectDirect(adminUrl);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Integration tests need Postgres, and none answered at ${new URL(adminUrl).host} (${reason}).\n` +
        "Run `npm run db:up` to start one with Docker, or set TEST_DATABASE_URL to a role that can " +
        "create databases.",
    );
  }
  await admin.query(`create database ${name}`);
  const database = await connectDirect(runUrl.href);
  try {
    await migrate(database, await readMigrations(MIGRATIONS_DIR));
  } finally {
    await database.end();
  }
  process.env[RUN_URL_VARIABLE] = runUrl.href;

  return async () => {
    // Drop even if a test left a connection open.
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.end();
  };
}
