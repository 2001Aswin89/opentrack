import type { Pool } from "../data/client";
import type { Caller } from "../http/api";

/**
 * The stand-in for sign-in until the auth step (LLD-backend 5.1): one workspace, one person, the
 * same ids as the demo's. This file imports no path aliases (the command line uses it). `authenticate` is the only thing sign-in replaces; the API and the
 * services already work with a `Caller`, so nothing else changes.
 */

/** The demo's one user, so "assigned to me" means the same on both data sources. */
export const SINGLE_USER_ID = "00000000-0000-7000-8000-000000000001";

export function singleUserAuthenticator(options: {
  pool: Pool;
  newId: () => string;
  /** What to call the one person, in the instance's language. */
  name?: string;
}): () => Promise<Caller> {
  let workspaceId: string | undefined;
  return async () => {
    workspaceId ??= await findOrCreateWorkspace(options.pool, options.newId);
    return { workspaceId, actorId: SINGLE_USER_ID, name: options.name };
  };
}

/** The one workspace, made on first use; the command line's import uses it too. */
export async function findOrCreateWorkspace(pool: Pool, newId: () => string): Promise<string> {
  const db = await pool.connect();
  try {
    await db.query("begin");
    // Two requests arriving together on a new database must not each create a workspace.
    await db.query("select pg_advisory_xact_lock(hashtextextended('single-user-workspace', 0))");
    const existing = await db.query("select id from workspace order by created_at, id limit 1");
    let id = existing.rows[0]?.id as string | undefined;
    if (!id) {
      id = newId();
      await db.query(
        "insert into workspace (id, name, slug) values ($1, 'OpenTrack', 'workspace')",
        [id],
      );
    }
    await db.query("commit");
    return id;
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    db.release();
  }
}
