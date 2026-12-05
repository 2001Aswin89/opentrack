import { describe, expect, it } from "vitest";

import { loadDatabaseSettings } from "./database";

/** Database settings (docs/TEST-PLAN.md S21-08). */

const URL = "postgres://plotstead:plotstead@localhost:5432/plotstead";

describe("S21-08 database settings", () => {
  it("has no database by default, and defaults for the rest", () => {
    expect(loadDatabaseSettings({})).toEqual({
      url: undefined,
      migrateUrl: undefined,
      poolMax: 10,
      pooled: false,
      idleTransactionTimeoutMs: 30_000,
    });
  });

  it("reads every setting, and migrates through DATABASE_URL unless told otherwise", () => {
    expect(
      loadDatabaseSettings({ DATABASE_URL: URL, DB_POOL_MAX: "20", IDLE_TX_TIMEOUT_MS: "5000" }),
    ).toMatchObject({ url: URL, migrateUrl: URL, poolMax: 20, idleTransactionTimeoutMs: 5000 });
    const direct = "postgres://owner:secret@db:5432/plotstead";
    expect(
      loadDatabaseSettings({ DATABASE_URL: URL, DATABASE_URL_MIGRATE: direct, DB_POOLED: "true" }),
    ).toMatchObject({ pooled: true, migrateUrl: direct });
  });

  it("treats an empty variable as not set", () => {
    expect(loadDatabaseSettings({ DATABASE_URL: "", DB_POOL_MAX: "" }).poolMax).toBe(10);
  });

  it("refuses a malformed address, a bad pool size or flag, and lists every problem", () => {
    const attempt = () =>
      loadDatabaseSettings({
        DATABASE_URL: "mysql://nope",
        DB_POOL_MAX: "0",
        DB_POOLED: "yes",
        IDLE_TX_TIMEOUT_MS: "soon",
      });
    expect(attempt).toThrow(/DATABASE_URL must be a Postgres address/);
    expect(attempt).toThrow(/DB_POOL_MAX must be a whole number from 1 to 100/);
    expect(attempt).toThrow(/DB_POOLED must be true or false/);
    expect(attempt).toThrow(/IDLE_TX_TIMEOUT_MS must be a whole number/);
    expect(() => loadDatabaseSettings({ DB_POOL_MAX: "101" })).toThrow(/from 1 to 100/);
    expect(() => loadDatabaseSettings({ DB_POOL_MAX: "2.5" })).toThrow(/whole number/);
  });

  it("needs a direct address for migrations when the pool is behind a pooler", () => {
    expect(() => loadDatabaseSettings({ DATABASE_URL: URL, DB_POOLED: "true" })).toThrow(
      /DATABASE_URL_MIGRATE must give a direct address/,
    );
  });
});
