import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEMO_USER_ID } from "@/client/local/local-data";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";

import { loadDatabaseSettings } from "../config/database";
import type { ServiceContext } from "../services/context";
import { createComment, listComments } from "../services/comment.service";
import { board, createProject } from "../services/project.service";
import {
  countTasks,
  getTaskByKey,
  listTasks,
  taskActivity,
  upcomingTasks,
} from "../services/task.service";

import { connectDirect, createPool, type Pool } from "./client";
import { migrate, readMigrations } from "./migrate";
import { pruneActivity, purgeDeletedTasks } from "./queries/maintenance";
import { scratchDatabase } from "./testing/database";
import { withTx } from "./tx";

/**
 * Query plans (LLD-backend 4, PLAN M2 exit; docs/TEST-PLAN.md S32-01, S32-02). One small
 * workspace sits among many tasks of others, as on a shared instance; the queries the services
 * really send are recorded and explained, and none may read the whole task or activity table.
 */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
const OTHER_TASKS = 20_000;
const OWN_TASKS = 300;
const BIG_TABLES = ["task", "activity", "task_label", "comment"];

let pool: Pool;
let drop: () => Promise<void>;
let ctx: ServiceContext;
let projectId: string;
const recorded: { text: string; values: unknown[] }[] = [];

/** The pool, with every query its connections run written down. */
function recordingPool(inner: Pool): Pool {
  const bound = (target: object, key: PropertyKey) => {
    const value = Reflect.get(target, key);
    return typeof value === "function" ? value.bind(target) : value;
  };
  return new Proxy(inner, {
    get(target, key) {
      if (key !== "connect") return bound(target, key);
      return async () => {
        const client = await target.connect();
        return new Proxy(client, {
          get(conn, name) {
            if (name !== "query") return bound(conn, name);
            return (text: unknown, values?: unknown[]) => {
              if (typeof text === "string") recorded.push({ text, values: values ?? [] });
              return conn.query(text as string, values);
            };
          },
        });
      };
    },
  });
}

/** Tasks across the project's statuses, some due, some deleted long ago, each with history. */
async function seed(workspaceId: string, project: string, tasks: number) {
  await pool.query(
    `insert into task (id, workspace_id, project_id, number, title, description, status_id,
                       priority, position, due_date, deleted_at)
     select gen_random_uuid(), $1, $2, n, 'Task ' || n, 'Some words about task ' || n,
            (select id from status where workspace_id = $1 and project_id = $2
              order by position offset (n % 3) limit 1),
            n % 5, 'a' || lpad(n::text, 6, '0'),
            case when n % 7 = 0 then date '2026-12-01' + (n % 30) end,
            case when n % 50 = 0 then now() - interval '40 days' end
       from generate_series(1, $3) as n`,
    [workspaceId, project, tasks],
  );
  await pool.query(
    `insert into activity (id, workspace_id, task_id, type, payload, created_at)
     select gen_random_uuid(), workspace_id, id, 'task.created',
            jsonb_build_object('type', 'task.created', 'title', title),
            now() - (number % 400) * interval '1 day'
       from task where workspace_id = $1`,
    [workspaceId],
  );
  await pool.query(
    `insert into comment (id, workspace_id, task_id, author_id, body, created_at)
     select gen_random_uuid(), workspace_id, id, 'someone', 'A comment on ' || title,
            now() - (number % 100) * interval '1 hour'
       from task, generate_series(1, 2) where workspace_id = $1 and number % 2 = 0`,
    [workspaceId],
  );
  const labels = [newId(), newId()];
  await pool.query(
    `insert into label (id, workspace_id, name, color)
     select id, $1, 'Label ' || ord, 'blue' from unnest($2::uuid[]) with ordinality as l(id, ord)`,
    [workspaceId, labels],
  );
  await pool.query(
    `insert into task_label (workspace_id, task_id, label_id)
     select workspace_id, id, ($2::uuid[])[1 + number % 2] from task
      where workspace_id = $1 and number % 3 = 0`,
    [workspaceId, labels],
  );
  await pool.query("update project set next_task_number = $3 where workspace_id = $1 and id = $2", [
    workspaceId,
    project,
    tasks + 1,
  ]);
}

async function workspace(name: string): Promise<ServiceContext> {
  const id = newId();
  await pool.query("insert into workspace (id, name, slug) values ($1, $2, $3)", [
    id,
    name,
    `ws-${id.slice(-8)}`,
  ]);
  return {
    pool,
    workspaceId: id,
    actorId: DEMO_USER_ID,
    now: () => new Date("2026-11-03T09:00:00Z"),
    newId,
    translate: t,
  };
}

beforeAll(async () => {
  const database = await scratchDatabase();
  drop = database.drop;
  const client = await connectDirect(database.url);
  try {
    await migrate(client, await readMigrations(MIGRATIONS_DIR));
  } finally {
    await client.end();
  }
  pool = createPool({
    ...loadDatabaseSettings({}),
    url: database.url,
    poolMax: 4,
    idleTransactionTimeoutMs: 30_000,
  });

  for (let i = 0; i < 4; i += 1) {
    const other = await workspace(`Other ${i}`);
    const project = await createProject(other, { name: "Busy", key: "BUSY" });
    await seed(other.workspaceId, project.id, OTHER_TASKS / 4);
  }
  ctx = await workspace("Small");
  projectId = (await createProject(ctx, { name: "Website", key: "WEB" })).id;
  await seed(ctx.workspaceId, projectId, OWN_TASKS);
  await pool.query("analyze");
  ctx = { ...ctx, pool: recordingPool(pool) };
}, 120_000);

afterAll(async () => {
  await pool?.end();
  await drop?.();
});

type PlanNode = { "Node Type": string; "Relation Name"?: string; Plans?: PlanNode[] };

function seqScans(node: PlanNode): string[] {
  const own =
    node["Node Type"] === "Seq Scan" && node["Relation Name"] ? [node["Relation Name"]] : [];
  return [...own, ...(node.Plans ?? []).flatMap(seqScans)];
}

/** The big tables a query would read in full. */
async function fullScans(text: string, values: unknown[]): Promise<string[]> {
  return withTx(pool, async (db) => {
    await db.query("select set_config('app.workspace_id', $1, true)", [ctx.workspaceId]);
    const { rows } = await db.query(`explain (format json) ${text}`, values);
    const plan = (rows[0]?.["QUERY PLAN"] as { Plan: PlanNode }[])[0]?.Plan;
    return (plan ? seqScans(plan) : []).filter((table) => BIG_TABLES.includes(table));
  });
}

async function expectIndexed(work: () => Promise<unknown>) {
  recorded.length = 0;
  await work();
  const reads = recorded.filter(({ text }) => /^\s*(select|with)\b/i.test(text));
  expect(reads.length).toBeGreaterThan(0);
  for (const { text, values } of reads) {
    expect(await fullScans(text, values), text.replace(/\s+/g, " ").slice(0, 300)).toEqual([]);
  }
}

describe("S32-01 the app's reads use indexes on a shared instance", () => {
  it("lists a project's tasks, sorted each way and filtered, one page at a time", async () => {
    for (const sort of ["board", "updated", "due", "created", "priority"] as const) {
      await expectIndexed(() => listTasks(ctx, { projectId, sort }, { limit: 50 }));
    }
    await expectIndexed(() => listTasks(ctx, { projectId, priority: [3, 4] }, { limit: 50 }));
    await expectIndexed(() => listTasks(ctx, { projectId, due: "overdue" }, { limit: 50 }));
    await expectIndexed(() => listTasks(ctx, { projectId }, { limit: 50, cursor: "100" }));
  });

  it("loads the board, the counts, a task by key and its history", async () => {
    await expectIndexed(() => board(ctx, projectId, {}, 30));
    await expectIndexed(() => countTasks(ctx, { projectId }, "status"));
    await expectIndexed(() => countTasks(ctx, { projectId }, "priority"));
    await expectIndexed(() => getTaskByKey(ctx, "WEB-17"));
    const task = await getTaskByKey(ctx, "WEB-17");
    await expectIndexed(() => taskActivity(ctx, task.id));
    await createComment(ctx, task.id, { body: "A note" });
    await expectIndexed(() => listComments(ctx, task.id));
  });

  it("S50-03 reads what is due across every project", async () => {
    await expectIndexed(() => upcomingTasks(ctx, { today: "2026-11-04", days: 7 }));
    await expectIndexed(() => upcomingTasks(ctx, { today: "2026-11-04", days: 30 }));
  });
});

describe("S32-02 maintenance reads only the old rows", () => {
  it("finds deleted tasks and old history through their own indexes", async () => {
    const before = new Date(Date.now() - 30 * 86_400_000);
    for (const query of [
      "select workspace_id, id from task where deleted_at < $1 order by deleted_at, id limit $2",
      "select workspace_id, id from activity where created_at < $1 order by created_at, id limit $2",
    ]) {
      expect(await fullScans(query, [before.toISOString(), 500]), query).toEqual([]);
    }
    // The statements themselves still find the old rows (rolled back, so the data stays).
    await expect(
      withTx(pool, async (db) => {
        expect(await purgeDeletedTasks(db, before, 10)).toBe(10);
        expect(await pruneActivity(db, before, 10)).toBe(10);
        throw new Error("roll back");
      }),
    ).rejects.toThrow("roll back");
  });
});
