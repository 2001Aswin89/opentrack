import { afterAll, describe, expect, it } from "vitest";

import { DEMO_USER_ID } from "@/client/local/local-data";
import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";

import { addWorkspace, testPool } from "../data/testing/database";
import { createApi } from "../http/api";
import { createTask } from "../services/task.service";

import { exportWorkspace } from "./export";
import { EXPORT_SCHEMA_VERSION, type ExportCounts, type ExportDocument } from "./format";
import { ImportError, importWorkspace } from "./import";

/** Export and import against a real database (docs/TEST-PLAN.md S29-01 to S29-07). */

const pool = testPool(6);
afterAll(() => pool.end());

const NOW = new Date("2026-11-03T09:00:00Z");

/** A workspace filled through the API, as the app would fill it. */
async function filledWorkspace() {
  const workspaceId = await addWorkspace(pool, "Studio");
  const handle = createApi({
    pool,
    authenticate: async () => ({ workspaceId, actorId: DEMO_USER_ID }),
    now: testClock().now,
    newId,
    translate: t,
    trustProxy: false,
    version: "test",
  });
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await handle(
      new Request(`http://app.test/api/v1${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    expect(response.status, `${method} ${path}`).toBeLessThan(300);
    // Every body read here is an object whose fields the test uses as ids and titles.
    return response.status === 204
      ? undefined
      : ((await response.json()) as Record<string, string>);
  };

  const project = await send("POST", "/projects", { name: "Website", description: "The site" });
  const second = await send("POST", "/projects", { name: "Mobile app" });
  await send("POST", `/projects/${second?.id}/archive`);
  const bug = await send("POST", "/labels", { name: "Bug", color: "red" });
  const idea = await send("POST", "/labels", { name: "Idea" });
  const parent = await send("POST", "/tasks", {
    projectId: project?.id,
    title: "Launch",
    description: "Ship it",
    priority: 3,
    dueDate: "2026-12-01",
  });
  const child = await send("POST", "/tasks", {
    projectId: project?.id,
    title: "Write copy",
    parentId: parent?.id,
  });
  await send("PUT", `/tasks/${child?.id}/labels`, { labelIds: [idea?.id, bug?.id] });
  const other = await send("POST", "/tasks", { projectId: project?.id, title: "Old task" });
  await send("DELETE", `/tasks/${other?.id}`);
  for (let i = 0; i < 5; i += 1) {
    await send("POST", "/tasks", { projectId: project?.id, title: `Task ${i}` });
  }
  await send("PATCH", `/tasks/${parent?.id}`, { title: "Launch v2", textVersion: 1 });
  await send("POST", `/tasks/${parent?.id}/comments`, { body: "Looks good" });
  const gone = await send("POST", `/tasks/${parent?.id}/comments`, { body: "Typo" });
  await send("DELETE", `/comments/${gone?.id}`);
  return { workspaceId, project, parent, child };
}

async function exported(workspaceId: string, batchSize?: number) {
  let counts: ExportCounts | undefined;
  let text = "";
  for await (const chunk of exportWorkspace({
    pool,
    workspaceId,
    now: () => NOW,
    appVersion: "0.1.0",
    batchSize,
    onDone: (done) => (counts = done),
  })) {
    text += chunk;
  }
  return { text, document: JSON.parse(text) as ExportDocument, counts };
}

/** The document without what differs between two workspaces holding the same data. */
const comparable = (document: ExportDocument) => ({
  ...document,
  workspace: { name: document.workspace.name, timezone: document.workspace.timezone },
});

describe("S29-01 export", () => {
  it("writes the versioned document with every section and no workspace ids", async () => {
    const { workspaceId, child } = await filledWorkspace();
    const { document, counts } = await exported(workspaceId);
    expect(document.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(document.exportedAt).toBe(NOW.toISOString());
    expect(document.app).toEqual({ version: "0.1.0" });
    expect(document.workspace).toMatchObject({ id: workspaceId, name: "Studio" });
    expect(document.members).toEqual([]);
    expect(counts).toEqual({
      projects: 2,
      statuses: document.statuses.length,
      labels: 2,
      tasks: 8,
      taskLabels: 2,
      comments: 2,
      activity: document.activity.length,
    });
    expect(document.statuses.length).toBeGreaterThan(0);
    expect(JSON.stringify(document)).not.toContain("workspaceId");
    const task = document.tasks.find((row) => row.id === child?.id);
    expect(task).toMatchObject({ title: "Write copy", parentId: child?.parentId });
    const launch = document.tasks.find((row) => row.title === "Launch v2");
    expect(launch?.dueDate).toBe("2026-12-01");
    expect(document.tasks.filter((row) => row.deletedAt !== null)).toHaveLength(1);
    expect(document.activity.every((row) => typeof row.payload === "object")).toBe(true);
  });

  it("is the same document in small batches as in one", async () => {
    const { workspaceId } = await filledWorkspace();
    expect((await exported(workspaceId, 1)).text).toBe((await exported(workspaceId)).text);
  });
});

describe("S29-02 the export is one snapshot", () => {
  it("leaves out a task created while the export is being read", async () => {
    const { workspaceId, project } = await filledWorkspace();
    const before = (await exported(workspaceId)).document.tasks.length;
    const chunks = exportWorkspace({ pool, workspaceId, now: () => NOW, appVersion: "x" });
    let text = (await chunks.next()).value as string;
    const extra = await importlessTask(workspaceId, String(project?.id));
    for await (const chunk of chunks) text += chunk;
    const document = JSON.parse(text) as ExportDocument;
    expect(document.tasks).toHaveLength(before);
    expect(document.tasks.some((row) => row.id === extra)).toBe(false);
  });

  it("gives its connection back when the reader stops early", async () => {
    const { workspaceId } = await filledWorkspace();
    const chunks = exportWorkspace({ pool, workspaceId, now: () => NOW, appVersion: "x" });
    await chunks.next();
    await chunks.return(undefined);
    expect(pool.totalCount - pool.idleCount).toBe(0);
  });
});

/** Adds a task straight into the table, as another request would while an export runs. */
async function importlessTask(workspaceId: string, projectId: string): Promise<string> {
  const id = newId();
  await pool.query(
    `insert into task (id, workspace_id, project_id, number, title, status_id, position)
     select $1, $2, $3, 999, 'Late', id, 'zz' from status
      where workspace_id = $2 and project_id = $3 limit 1`,
    [id, workspaceId, projectId],
  );
  return id;
}

describe("S53-05 repeating tasks in an export", () => {
  it("carries the repeat, and an export from before it existed still imports", async () => {
    const { workspaceId, project } = await filledWorkspace();
    const ctx = {
      pool,
      workspaceId,
      actorId: DEMO_USER_ID,
      now: () => NOW,
      newId,
      translate: t,
    };
    const repeating = await createTask(ctx, {
      projectId: project?.id ?? "",
      title: "Monthly invoice",
      repeat: "monthly",
      dueDate: "2026-11-30",
    });
    const document = (await exported(workspaceId)).document;
    expect(document.tasks.find((row) => row.id === repeating.id)?.repeat).toBe("monthly");

    const older = {
      ...document,
      // An export from before repeating tasks: its task rows have no repeat column.
      tasks: document.tasks.map(
        (row) =>
          Object.fromEntries(Object.entries(row).filter(([column]) => column !== "repeat")) as Omit<
            typeof row,
            "repeat"
          >,
      ),
    };
    const target = await addWorkspace(pool);
    await importWorkspace({ pool, workspaceId: target, document: older });
    const { rows } = await pool.query(
      "select count(*)::int as n from task where workspace_id = $1 and repeat is not null",
      [target],
    );
    expect(rows[0]?.n).toBe(0);
  });
});

describe("S29-03 import", () => {
  it("loads an export into an empty workspace, and exporting that gives the same data", async () => {
    const { workspaceId } = await filledWorkspace();
    const original = (await exported(workspaceId)).document;
    const target = await addWorkspace(pool, "Empty");
    const counts = await importWorkspace({ pool, workspaceId: target, document: original });
    expect(counts.tasks).toBe(8);
    const copy = (await exported(target)).document;
    expect(comparable(copy)).toEqual(comparable(original));
  });

  it("works in small batches", async () => {
    const { workspaceId } = await filledWorkspace();
    const original = (await exported(workspaceId)).document;
    const target = await addWorkspace(pool);
    await importWorkspace({ pool, workspaceId: target, document: original, batchSize: 1 });
    expect(comparable((await exported(target)).document)).toEqual(comparable(original));
  });

  it("keeps the imported workspace usable: new tasks continue the numbering", async () => {
    const { workspaceId, project } = await filledWorkspace();
    const target = await addWorkspace(pool);
    await importWorkspace({
      pool,
      workspaceId: target,
      document: (await exported(workspaceId)).document,
    });
    const { rows } = await pool.query(
      "select next_task_number from project where workspace_id = $1 and id = $2",
      [target, project?.id],
    );
    expect(rows[0]?.next_task_number).toBe(9);
  });
});

describe("S29-04 import refuses a workspace that is not empty", () => {
  it("says so and changes nothing", async () => {
    const { workspaceId } = await filledWorkspace();
    const document = (await exported(workspaceId)).document;
    await expect(importWorkspace({ pool, workspaceId, document })).rejects.toThrow(
      /import needs an empty one/,
    );
    expect((await exported(workspaceId)).document.tasks).toHaveLength(8);
  });
});

describe("S29-05 a broken file lands nothing", () => {
  it("rolls back everything when one row is wrong", async () => {
    const { workspaceId } = await filledWorkspace();
    const document = (await exported(workspaceId)).document;
    const broken = {
      ...document,
      tasks: document.tasks.map((row, index) =>
        index === document.tasks.length - 1 ? { ...row, statusId: newId() } : row,
      ),
    };
    const target = await addWorkspace(pool, "Target");
    const failure = importWorkspace({ pool, workspaceId: target, document: broken });
    await expect(failure).rejects.toBeInstanceOf(ImportError);
    await expect(failure).rejects.toThrow(/Could not import tasks/);
    const after = (await exported(target)).document;
    expect([after.projects, after.labels, after.tasks]).toEqual([[], [], []]);
    expect(after.workspace.name).toBe("Target");
  });

  it("refuses what is not an export, or a section that is not a list", async () => {
    const target = await addWorkspace(pool);
    for (const [document, message] of [
      [[], /not an Plotstead export/],
      [{ hello: 1 }, /no schemaVersion/],
      [{ schemaVersion: 1, tasks: "many" }, /tasks must be a list of rows/],
    ] as const) {
      await expect(importWorkspace({ pool, workspaceId: target, document })).rejects.toThrow(
        message,
      );
    }
  });
});

describe("S29-06 schema versions", () => {
  it("refuses an export from a newer version, saying to upgrade", async () => {
    const target = await addWorkspace(pool);
    await expect(
      importWorkspace({
        pool,
        workspaceId: target,
        document: { schemaVersion: EXPORT_SCHEMA_VERSION + 1 },
      }),
    ).rejects.toThrow(/Upgrade Plotstead first/);
  });
});

describe("S29-07 GET /api/v1/export", () => {
  it("downloads the document as a file, once a minute per workspace", async () => {
    const { workspaceId } = await filledWorkspace();
    const { createTokenBucketLimiter } = await import("../http/rate-limit");
    const handle = createApi({
      pool,
      authenticate: async () => ({ workspaceId, actorId: DEMO_USER_ID }),
      now: () => NOW,
      newId,
      translate: t,
      trustProxy: false,
      version: "0.1.0",
      rateLimiter: createTokenBucketLimiter({ now: () => 0, maxKeys: 10, idleMs: 60_000 }),
      rateLimits: { readPerMinute: 0, writePerMinute: 0, exportPerMinute: 1 },
    });
    const download = () => handle(new Request("http://app.test/api/v1/export"));

    const response = await download();
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="plotstead-export-2026-11-03.json"',
    );
    const document = (await response.json()) as ExportDocument;
    expect(document).toEqual((await exported(workspaceId)).document);

    const again = await download();
    expect(again.status).toBe(429);
    expect(again.headers.get("retry-after")).not.toBeNull();
  });
});
