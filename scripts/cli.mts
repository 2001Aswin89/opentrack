/**
 * The admin command line (LLD-backend 12), wired to the real database, clock and console.
 *
 * Usage: npm run cli -- maintenance:run [--task <name>]   (set DATABASE_URL first)
 */
import { runCli } from "../src/server/cli/cli.ts";
import { createPool } from "../src/server/data/client.ts";
import { runMaintenance } from "../src/server/maintenance/runner.ts";

process.exitCode = await runCli(process.argv.slice(2), {
  env: process.env,
  now: () => new Date(),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
  createPool,
  runMaintenance,
});
