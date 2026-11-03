import { Client, Pool } from "pg";

import type { DatabaseSettings } from "../config/database";

/**
 * The only importer of the `pg` driver (LLD-backend 1.1): the connection pool for the app, and
 * a direct connection for migrations and tools.
 */

/**
 * The pool. A connection that fails while idle (Postgres restarted, an administrator ended it)
 * is told to `onIdleError` and replaced on next use; without a listener the driver would end the
 * whole process.
 */
export function createPool(
  settings: DatabaseSettings,
  options: { onIdleError?: (error: Error) => void } = {},
): Pool {
  if (!settings.url) throw new Error("DATABASE_URL is not set.");
  const pool = new Pool({
    connectionString: settings.url,
    max: settings.poolMax,
    idle_in_transaction_session_timeout: settings.idleTransactionTimeoutMs,
  });
  pool.on(
    "error",
    options.onIdleError ??
      ((error) => console.error("A database connection failed while idle:", error.message)),
  );
  return pool;
}

/** One direct, unpooled connection, already connected; the caller ends it. */
export async function connectDirect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export type { Pool, PoolClient } from "pg";
