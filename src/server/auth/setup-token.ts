import type { Pool } from "../data/client";
import type { Db } from "../data/tx";

import { hashToken, newToken, sameSecret } from "./tokens.ts";

/**
 * The first-run setup token (HLD 9, LLD-backend 4.2, R12; TEST-PLAN S58-03, S58-08). Setup
 * always needs one, so a new instance on the internet cannot be claimed by whoever finds it
 * first. It is `SETUP_TOKEN` when the operator sets one; otherwise the app makes one at start,
 * keeps only its hash and prints it once. It is forgotten when setup completes.
 *
 * This file imports no path aliases (the command line uses it).
 */

const HASH_KEY = "setup_token_hash";
/** Serialises making the token and setup itself across replicas (LLD-backend 4.2). */
export const SETUP_LOCK = 727275;

async function lockedTx<T>(pool: Pool, work: (db: Db) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("select pg_advisory_xact_lock($1)", [SETUP_LOCK]);
    const result = await work(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}

/** Whether nobody has set the instance up yet (no user exists). */
export async function needsSetup(db: Pick<Db, "query">): Promise<boolean> {
  const { rows } = await db.query<{ has_user: boolean }>(
    "select exists (select 1 from app_user) as has_user",
  );
  return !rows[0]?.has_user;
}

/**
 * At start: makes a setup token if the instance needs one and has none, and returns it so it can
 * be printed. Returns null when there is nothing to print: setup is done, `SETUP_TOKEN` is set, or
 * another start (or replica) already made the token.
 */
export async function ensureSetupToken(
  pool: Pool,
  options: { configured?: string },
): Promise<string | null> {
  if (options.configured) return null;
  return lockedTx(pool, async (db) => {
    if (!(await needsSetup(db))) return null;
    const existing = await db.query("select 1 from instance_setting where key = $1", [HASH_KEY]);
    if (existing.rowCount) return null;
    const token = newToken();
    await db.query("insert into instance_setting (key, value) values ($1, $2)", [
      HASH_KEY,
      hashToken(token),
    ]);
    return token;
  });
}

/** A new setup token in place of the old one (`setup:token --rotate`); null once set up. */
export async function rotateSetupToken(pool: Pool): Promise<string | null> {
  return lockedTx(pool, async (db) => {
    if (!(await needsSetup(db))) return null;
    const token = newToken();
    await db.query(
      `insert into instance_setting (key, value) values ($1, $2)
       on conflict (key) do update set value = excluded.value, updated_at = now()`,
      [HASH_KEY, hashToken(token)],
    );
    return token;
  });
}

/** Whether `given` is the setup token: `SETUP_TOKEN` when set, else the one made at start. */
export async function isSetupToken(
  db: Pick<Db, "query">,
  given: string,
  configured: string | undefined,
): Promise<boolean> {
  if (configured) return sameSecret(given, configured);
  const { rows } = await db.query<{ value: string }>(
    "select value from instance_setting where key = $1",
    [HASH_KEY],
  );
  const stored = rows[0]?.value;
  return stored !== undefined && sameSecret(hashToken(given), stored);
}

/** Forgets the setup token, in setup's own transaction. */
export async function forgetSetupToken(db: Pick<Db, "query">): Promise<void> {
  await db.query("delete from instance_setting where key = $1", [HASH_KEY]);
}

export { lockedTx as withSetupLock };
