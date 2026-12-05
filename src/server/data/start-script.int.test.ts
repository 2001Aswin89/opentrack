import { spawnSync } from "node:child_process";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { connectDirect } from "./client";
import { childEnv, scratchDatabase } from "./testing/database";

/**
 * The container's start (scripts/start.mts; docs/TEST-PLAN.md S30-02, S30-03). Run from the
 * checkout, where there is no standalone server.js, so a good start ends right after the
 * migrations with that one message; the image has the server next to it.
 */

let url: string;
let drop: () => Promise<void>;

beforeAll(async () => {
  ({ url, drop } = await scratchDatabase());
});
afterAll(() => drop());

function start(env: Record<string, string>) {
  return spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--no-warnings=ExperimentalWarning", "scripts/start.mts"],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      env: childEnv(env),
    },
  );
}

async function appliedMigrations(): Promise<number> {
  const client = await connectDirect(url);
  try {
    const { rows } = await client.query(
      "select count(*)::int as n from information_schema.tables where table_name = 'task'",
    );
    return rows[0]?.n as number;
  } finally {
    await client.end();
  }
}

describe("S30-02 the start applies migrations first", () => {
  it("leaves them alone with MIGRATE_ON_BOOT=false", async () => {
    const run = start({ DATABASE_URL: url, MIGRATE_ON_BOOT: "false" });
    expect(run.stdout).not.toMatch(/Applied/);
    expect(await appliedMigrations()).toBe(0);
  }, 30_000);

  it("applies them, then hands over to the server", async () => {
    const run = start({ DATABASE_URL: url });
    expect(run.stdout).toMatch(/^Applied \d+: 0001_initial\.sql/);
    expect(await appliedMigrations()).toBe(1);
    expect(run.stderr).toMatch(
      /No server at .*server\.js: build with OPENTRACK_STANDALONE=1 first\./,
    );
    expect(run.status).toBe(1);

    const again = start({ DATABASE_URL: url });
    expect(again.stdout).toMatch(/^Database is up to date/);
  }, 30_000);
});

describe("S30-03 the start refuses bad settings plainly", () => {
  it("names the missing database, a bad value and an unreachable database", () => {
    expect(start({}).stderr).toMatch(/DATABASE_URL is not set/);
    expect(start({ DATABASE_URL: url, TRUST_PROXY: "yes" }).stderr).toMatch(
      /TRUST_PROXY must be true or false/,
    );
    const down = start({ DATABASE_URL: "postgres://nobody:x@127.0.0.1:1/none" });
    expect(down.stderr).toMatch(/^Could not apply migrations:/);
    expect(down.status).toBe(1);
  }, 30_000);
});
