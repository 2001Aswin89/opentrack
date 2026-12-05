/**
 * The admin command line (LLD-backend 12), wired to the real database, clock, files and console.
 *
 * Usage: npm run cli -- <command>   (set DATABASE_URL first; `npm run cli -- --help` lists them)
 */
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";

import pkg from "../package.json" with { type: "json" };
import { rotateSetupToken } from "../src/server/auth/setup-token.ts";
import { runCli } from "../src/server/cli/cli.ts";
import { createPool } from "../src/server/data/client.ts";
import { exportWorkspace } from "../src/server/export/export.ts";
import { importWorkspace } from "../src/server/export/import.ts";
import { runMaintenance } from "../src/server/maintenance/runner.ts";
import { findOrCreateWorkspace } from "../src/server/tenancy/single-user.ts";

process.exitCode = await runCli(process.argv.slice(2), {
  env: process.env,
  now: () => new Date(),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
  createPool,
  runMaintenance,
  exportWorkspace,
  importWorkspace,
  defaultWorkspace: (pool) => findOrCreateWorkspace(pool, randomUUID),
  rotateSetupToken,
  readFile: (path) => readFile(path, "utf8"),
  writeFile: (path, chunks) => pipeline(Readable.from(chunks), createWriteStream(path)),
  appVersion: pkg.version,
});
