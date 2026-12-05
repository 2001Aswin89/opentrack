/**
 * Starts the built app against a fresh database, for the browser tests that run on the server
 * (`npm run test:server`, e2e/server-app.spec.ts): makes `pm_e2e_<random>` on the server named by
 * TEST_DATABASE_URL (default: the one from `npm run db:up`), migrates it, runs `next start` on
 * SERVER_E2E_PORT (default 3400), and drops the database when stopped.
 *
 * Run `npm run build` first. Databases a killed earlier run left behind are dropped at the start.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";

import { connectDirect } from "../src/server/data/client.ts";
import { migrate, readMigrations } from "../src/server/data/migrate.ts";

const adminUrl =
  process.env.TEST_DATABASE_URL || "postgres://plotstead:plotstead@localhost:5432/postgres";
const port = process.env.SERVER_E2E_PORT ?? "3400";
const name = `pm_e2e_${randomBytes(6).toString("hex")}`;

const admin = await connectDirect(adminUrl);
const old = await admin.query("select datname from pg_database where datname like 'pm_e2e_%'");
for (const row of old.rows) {
  await admin.query(`drop database if exists ${String(row.datname)} with (force)`);
}
await admin.query(`create database ${name}`);

const url = new URL(adminUrl);
url.pathname = `/${name}`;
const database = await connectDirect(url.href);
await migrate(
  database,
  await readMigrations(fileURLToPath(new URL("../migrations", import.meta.url))),
);
await database.end();

const server = spawn(`npx next start --port ${port}`, {
  shell: true,
  stdio: "inherit",
  env: {
    ...process.env,
    DATABASE_URL: url.href,
    // The tests set the instance up with this test token (e2e/server-app.spec.ts), and every test
    // signs in from the same address, so the sign-in limit is off.
    SETUP_TOKEN: process.env.SETUP_TOKEN ?? "e2e-setup-token-0001",
    RATE_LIMIT_SIGN_IN_PER_10MIN: "0",
  },
});

let stopping = false;
async function stop(code: number) {
  if (stopping) return;
  stopping = true;
  server.kill();
  await admin.query(`drop database if exists ${name} with (force)`).catch(() => undefined);
  await admin.end().catch(() => undefined);
  process.exit(code);
}
process.on("SIGINT", () => void stop(0));
process.on("SIGTERM", () => void stop(0));
server.on("exit", (code) => void stop(code ?? 0));
