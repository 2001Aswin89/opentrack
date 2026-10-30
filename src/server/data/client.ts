import { Client, Pool } from "pg";

import type { DatabaseSettings } from "../config/database";

/**
 * The only importer of the `pg` driver (LLD-backend 1.1): the connection pool for the app, and
 * a direct connection for migrations and tools.
 */

export function createPool(settings: DatabaseSettings): Pool {
  if (!settings.url) throw new Error("DATABASE_URL is not set.");
  return new Pool({
    connectionString: settings.url,
    max: settings.poolMax,
    idle_in_transaction_session_timeout: settings.idleTransactionTimeoutMs,
  });
}

/** One direct, unpooled connection, already connected; the caller ends it. */
export async function connectDirect(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export type { Pool, PoolClient } from "pg";
