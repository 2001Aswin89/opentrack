import { randomUUID } from "node:crypto";

import { connectDirect, createPool, type Pool } from "../client";
import { loadDatabaseSettings } from "../../config/database";

/** Helpers for integration tests: the run's database, and fresh workspaces to work in. */

/** The address of this run's database (set by the global setup). */
export function runDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL_RUN;
  if (!url) throw new Error("No test database: run integration tests with `npm run test:int`.");
  return url;
}

export function testPool(max = 5): Pool {
  return createPool({
    ...loadDatabaseSettings({}),
    url: runDatabaseUrl(),
    poolMax: max,
    idleTransactionTimeoutMs: 30_000,
  });
}

/** A new, empty database inside the run's server, for tests that migrate it themselves. */
export async function scratchDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const name = `pm_scratch_${randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const url = new URL(runDatabaseUrl());
  const admin = await connectDirect(
    Object.assign(new URL(url.href), { pathname: "/postgres" }).href,
  );
  await admin.query(`create database ${name}`);
  url.pathname = `/${name}`;
  return {
    url: url.href,
    drop: async () => {
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
}

/** Inserts a workspace, returning its id. The slug is made unique. */
export async function addWorkspace(pool: Pool, name = "Test workspace"): Promise<string> {
  const id = randomUUID();
  await pool.query("insert into workspace (id, name, slug) values ($1, $2, $3)", [
    id,
    name,
    `ws-${id.slice(0, 8)}`,
  ]);
  return id;
}

/** Inserts a project and one status in it. */
export async function addProject(
  pool: Pool,
  workspaceId: string,
  key = "WEB",
): Promise<{ projectId: string; statusId: string }> {
  const projectId = randomUUID();
  const statusId = randomUUID();
  await pool.query("insert into project (id, workspace_id, key, name) values ($1, $2, $3, $4)", [
    projectId,
    workspaceId,
    key,
    `Project ${key}`,
  ]);
  await pool.query(
    "insert into status (id, workspace_id, project_id, name, category, position) values ($1, $2, $3, 'To do', 'todo', 'a0')",
    [statusId, workspaceId, projectId],
  );
  return { projectId, statusId };
}

/** Inserts a task in a project's status. */
export async function addTask(
  pool: Pool,
  ids: { workspaceId: string; projectId: string; statusId: string },
  number: number,
  title = `Task ${number}`,
): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into task (id, workspace_id, project_id, number, title, status_id, position)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [id, ids.workspaceId, ids.projectId, number, title, ids.statusId, `a${number}`],
  );
  return id;
}

/**
 * An environment for a child process that sees only `settings` (and what the operating system
 * needs to start a program), so the test's own settings never leak into it.
 */
export function childEnv(settings: Record<string, string>): NodeJS.ProcessEnv {
  const keep = ["PATH", "Path", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE"];
  const base = Object.fromEntries(
    keep.flatMap((name) => (process.env[name] === undefined ? [] : [[name, process.env[name]]])),
  ) as Record<string, string>;
  // Next.js types make NODE_ENV required; a child started here sets its own when it needs one.
  return { ...base, ...settings } as NodeJS.ProcessEnv;
}
