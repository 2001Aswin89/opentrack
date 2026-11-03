import { describe, expect, it, vi } from "vitest";

import { loadDatabaseSettings } from "../config/database";

import { createPool } from "./client";
import { runDatabaseUrl, testPool } from "./testing/database";

/** The pool survives a lost connection (docs/TEST-PLAN.md S35-01). */

describe("S35-01 a connection lost while idle", () => {
  it("is reported and replaced, and the pool keeps working", async () => {
    const onIdleError = vi.fn();
    const pool = createPool(
      {
        ...loadDatabaseSettings({}),
        url: runDatabaseUrl(),
        poolMax: 2,
        idleTransactionTimeoutMs: 30_000,
      },
      { onIdleError },
    );
    const admin = testPool(1);
    try {
      const { rows } = await pool.query("select pg_backend_pid() as pid");
      // The connection is back in the pool, idle, when the server ends it.
      await admin.query("select pg_terminate_backend($1)", [rows[0]?.pid]);
      await vi.waitFor(() => expect(onIdleError).toHaveBeenCalledTimes(1));
      expect(String(onIdleError.mock.calls[0]?.[0]?.message)).toMatch(/terminat/i);
      const again = await pool.query("select 1 as ok");
      expect(again.rows[0]?.ok).toBe(1);
    } finally {
      await pool.end();
      await admin.end();
    }
  });
});
