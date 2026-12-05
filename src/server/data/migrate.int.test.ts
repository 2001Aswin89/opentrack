import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { connectDirect } from "./client";
import { migrate, MigrationError, readMigrations, type Migration } from "./migrate";
import { scratchDatabase } from "./testing/database";

/** The migration runner against a real database (docs/TEST-PLAN.md S21-01 to S21-03). */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
const drops: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (drops.length) await drops.pop()?.();
});

async function empty() {
  const database = await scratchDatabase();
  drops.push(database.drop);
  return database.url;
}

const tableNames = async (url: string) => {
  const client = await connectDirect(url);
  try {
    const { rows } = await client.query(
      "select table_name from information_schema.tables where table_schema = 'public' order by 1",
    );
    return rows.map((row) => String(row.table_name));
  } finally {
    await client.end();
  }
};

describe("S21-01 migrations apply once, in order", () => {
  it("applies the real migrations to an empty database, and a second run changes nothing", async () => {
    const url = await empty();
    const migrations = await readMigrations(MIGRATIONS_DIR);
    expect(migrations.map((m) => m.name)[0]).toBe("0001_initial.sql");
    const client = await connectDirect(url);
    try {
      expect(await migrate(client, migrations)).toEqual(migrations.map((m) => m.name));
      expect(await migrate(client, migrations)).toEqual([]);
      const { rows } = await client.query("select name from schema_migration order by name");
      expect(rows.map((row) => row.name)).toEqual(migrations.map((m) => m.name));
    } finally {
      await client.end();
    }
    expect(await tableNames(url)).toEqual(
      expect.arrayContaining([
        "workspace",
        "project",
        "status",
        "task",
        "label",
        "task_label",
        "activity",
      ]),
    );
  });

  it("applies new migrations after earlier ones, in name order, leaving applied ones alone", async () => {
    const url = await empty();
    const first: Migration = { name: "0001_a.sql", sql: "create table a (id int)" };
    const second: Migration = { name: "0002_b.sql", sql: "create table b (id int)" };
    const client = await connectDirect(url);
    try {
      expect(await migrate(client, [first])).toEqual(["0001_a.sql"]);
      expect(await migrate(client, [first, second])).toEqual(["0002_b.sql"]);
    } finally {
      await client.end();
    }
  });

  it("refuses an applied migration that has been edited since", async () => {
    const url = await empty();
    const client = await connectDirect(url);
    try {
      await migrate(client, [{ name: "0001_a.sql", sql: "create table a (id int)" }]);
      await expect(
        migrate(client, [{ name: "0001_a.sql", sql: "create table a (id bigint)" }]),
      ).rejects.toThrow(/was changed after it was applied/);
    } finally {
      await client.end();
    }
  });

  it("reads only the numbered files, not the folder of unapplied policies", async () => {
    const names = (await readMigrations(MIGRATIONS_DIR)).map((m) => m.name);
    expect(names.every((name) => /^\d{4}_.+\.sql$/.test(name))).toBe(true);
  });
});

describe("S21-02 a failing migration changes nothing", () => {
  it("rolls back its own work, stops the run, and keeps the migrations before it", async () => {
    const url = await empty();
    const client = await connectDirect(url);
    const migrations: Migration[] = [
      { name: "0001_ok.sql", sql: "create table ok (id int)" },
      { name: "0002_bad.sql", sql: "create table half (id int); select 1 / 0;" },
      { name: "0003_never.sql", sql: "create table never (id int)" },
    ];
    try {
      const failure = await migrate(client, migrations).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(MigrationError);
      expect((failure as MigrationError).migration).toBe("0002_bad.sql");
      expect((failure as Error).message).toMatch(/division by zero/);
      expect((failure as Error).message).toMatch(/Nothing it did was kept/);
      const { rows } = await client.query("select name from schema_migration");
      expect(rows.map((row) => row.name)).toEqual(["0001_ok.sql"]);
    } finally {
      await client.end();
    }
    const tables = await tableNames(url);
    expect(tables).toContain("ok");
    expect(tables).not.toContain("half");
    expect(tables).not.toContain("never");
  });
});

describe("S21-03 runners started together apply each migration once", () => {
  it("serialises through the lock", async () => {
    const url = await empty();
    const migrations = await readMigrations(MIGRATIONS_DIR);
    const clients = await Promise.all([1, 2, 3, 4].map(() => connectDirect(url)));
    try {
      const results = await Promise.all(clients.map((client) => migrate(client, migrations)));
      const applied = results.flat();
      expect(applied.sort()).toEqual(migrations.map((m) => m.name).sort());
      expect(results.filter((names) => names.length > 0)).toHaveLength(1);
    } finally {
      await Promise.all(clients.map((client) => client.end()));
    }
  });
});
