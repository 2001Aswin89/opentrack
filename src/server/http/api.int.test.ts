import { afterAll, describe, expect, it, vi } from "vitest";

import { DEMO_USER_ID } from "@/client/local/local-data";
import { testClock } from "@/client/local/testing";
import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";

import { addWorkspace, scratchDatabase, testPool } from "../data/testing/database";
import { SINGLE_USER_ID, singleUserAuthenticator } from "../tenancy/single-user";

import { createApi, type ApiDeps } from "./api";
import { createTokenBucketLimiter } from "./rate-limit";

/** The HTTP API called directly, without a server (docs/TEST-PLAN.md S24-02 to S24-09). */

const pool = testPool(10);
afterAll(() => pool.end());

async function api(overrides: Partial<ApiDeps> = {}) {
  const workspaceId = await addWorkspace(pool);
  const onError = vi.fn();
  const handle = createApi({
    pool,
    authenticate: async () => ({ workspaceId, actorId: DEMO_USER_ID }),
    now: testClock().now,
    newId,
    translate: t,
    trustProxy: false,
    version: "9.9.9",
    onError,
    ...overrides,
  });
  const send = (
    method: string,
    path: string,
    init: { body?: unknown; headers?: HeadersInit } = {},
  ) =>
    handle(
      new Request(`http://app.test/api/v1${path}`, {
        method,
        headers: { "content-type": "application/json", ...init.headers },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
    );
  return { send, handle, onError, workspaceId };
}

const json = async (response: Response) => (await response.json()) as Record<string, unknown>;

describe("S26-02 rate limits", () => {
  it("refuses changes past the limit with Retry-After, while reads and the health check pass", async () => {
    const rateLimiter = createTokenBucketLimiter({ now: () => 0, maxKeys: 10, idleMs: 60_000 });
    const { send } = await api({
      rateLimiter,
      rateLimits: { readPerMinute: 0, writePerMinute: 2 },
    });
    const create = (name: string) => send("POST", "/projects", { body: { name } });
    expect((await create("One")).status).toBe(201);
    expect((await create("Two")).status).toBe(201);
    const refused = await create("Three");
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("30");
    expect(await json(refused)).toMatchObject({ code: "rate_limited", retryAfter: 30 });
    expect((await send("GET", "/projects")).status).toBe(200);
    expect((await send("GET", "/healthz")).status).toBe(200);
  });
});

describe("S24-02 failures are problem+json", () => {
  it("says what went wrong in the error model's terms", async () => {
    const { send } = await api();
    const missing = await send("GET", "/projects/NOPE");
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-type")).toBe("application/problem+json");
    expect(await json(missing)).toMatchObject({ code: "not_found", status: 404 });

    const invalid = await send("POST", "/projects", { body: { name: "   " } });
    expect(invalid.status).toBe(422);
    const problem = await json(invalid);
    expect(problem).toMatchObject({ code: "validation_failed", status: 422 });
    expect(problem.errors).toEqual([expect.objectContaining({ path: "name" })]);
    expect(typeof problem.requestId).toBe("string");

    await send("POST", "/projects", { body: { name: "Website", key: "WEB" } });
    const taken = await send("POST", "/projects", { body: { name: "Other", key: "WEB" } });
    expect([taken.status, (await json(taken)).code]).toEqual([409, "key_taken"]);
  });

  it("gives a stale edit a 409 and an archived project's write a 409", async () => {
    const { send } = await api();
    const project = await json(await send("POST", "/projects", { body: { name: "Website" } }));
    await send("PATCH", `/projects/${project.id}`, { body: { name: "New", version: 1 } });
    const stale = await send("PATCH", `/projects/${project.id}`, {
      body: { name: "Old", version: 1 },
    });
    expect([stale.status, (await json(stale)).code]).toEqual([409, "version_conflict"]);
    await send("POST", `/projects/${project.id}/archive`);
    const archived = await send("POST", "/tasks", {
      body: { projectId: project.id, title: "Task" },
    });
    expect([archived.status, (await json(archived)).code]).toEqual([409, "project_archived"]);
  });

  it("reports an unexpected failure to the host and tells the caller nothing about it", async () => {
    const broken = new Error('password=hunter2 relation "secret_table" does not exist');
    const { send, onError } = await api({
      authenticate: async () => {
        throw broken;
      },
    });
    const response = await send("GET", "/projects");
    expect(response.status).toBe(500);
    const text = JSON.stringify(await json(response));
    expect(text).toContain("internal_error");
    expect(text).not.toMatch(/hunter2|secret_table/);
    expect(onError).toHaveBeenCalledWith(broken, expect.any(String));
  });

  it("does not report errors the caller caused", async () => {
    const { send, onError } = await api();
    await send("GET", "/projects/NOPE");
    await send("POST", "/projects", { body: {} });
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("S24-03 requests from other sites", () => {
  const change = (origin: string | undefined, extra: HeadersInit = {}) => ({
    body: { name: "Website" },
    headers: origin === undefined ? extra : { origin, ...extra },
  });

  it("refuses a change that names another site, and accepts the same site or none", async () => {
    const { send } = await api();
    const foreign = await send("POST", "/projects", change("https://evil.example"));
    expect([foreign.status, (await json(foreign)).code]).toEqual([403, "forbidden"]);
    expect(
      (await send("POST", "/projects", change("http://app.test", { host: "app.test" }))).status,
    ).toBe(201);
    expect((await send("POST", "/projects", change(undefined, {}))).status).toBe(201);
    // Reading is not a change.
    expect(
      (await send("GET", "/projects", { headers: { origin: "https://evil.example" } })).status,
    ).toBe(200);
  });

  it("believes x-forwarded-host only behind a trusted proxy", async () => {
    const forwarded = { "x-forwarded-host": "tasks.example.com" };
    const untrusted = await api({ trustProxy: false });
    const refused = await untrusted.send(
      "POST",
      "/projects",
      change("https://tasks.example.com", forwarded),
    );
    expect(refused.status).toBe(403);
    const trusted = await api({ trustProxy: true });
    const accepted = await trusted.send(
      "POST",
      "/projects",
      change("https://tasks.example.com", forwarded),
    );
    expect(accepted.status).toBe(201);
  });
});

describe("S24-04 malformed requests", () => {
  it("answers bad JSON with 400, an oversize body with 413, and unknown routes with 404", async () => {
    const { handle } = await api();
    const post = (body: string, headers: HeadersInit = {}) =>
      handle(
        new Request("http://app.test/api/v1/projects", {
          method: "POST",
          headers: { "content-type": "application/json", ...headers },
          body,
        }),
      );
    const bad = await post("{not json");
    expect([bad.status, (await json(bad)).code]).toEqual([400, "bad_request"]);
    const large = await post(JSON.stringify({ name: "x".repeat(1_100_000) }));
    expect([large.status, (await json(large)).code]).toEqual([413, "payload_too_large"]);
    const declared = await post("{}", { "content-length": "2000000" });
    expect(declared.status).toBe(413);

    for (const [method, path] of [
      ["GET", "/nothing"],
      ["DELETE", "/projects"],
      ["GET", "/projects/a/b/c/d"],
    ] as const) {
      const response = await handle(new Request(`http://app.test/api/v1${path}`, { method }));
      expect([response.status, (await json(response)).code]).toEqual([404, "not_found"]);
    }
  });

  it("treats a body that is not an object as an empty one, which validation then refuses", async () => {
    const { send } = await api();
    expect((await send("POST", "/projects", { body: [1, 2] })).status).toBe(422);
    expect((await send("POST", "/projects", { body: "text" })).status).toBe(422);
  });
});

describe("S24-05 numbers and cursors in the query", () => {
  it("are bad requests when they cannot be read", async () => {
    const { send } = await api();
    const project = await json(await send("POST", "/projects", { body: { name: "Website" } }));
    const list = (query: string) => send("GET", `/tasks?projectId=${project.id}${query}`);
    for (const query of ["&limit=many", "&cursor=nope", "&cursor=-3"]) {
      const response = await list(query);
      expect([response.status, (await json(response)).code], query).toEqual([400, "bad_request"]);
    }
    const counts = await send("GET", `/tasks/counts?projectId=${project.id}&by=colour`);
    expect([counts.status, (await json(counts)).code]).toEqual([400, "bad_request"]);
    const priority = await list("&priority=2,high");
    expect(priority.status).toBe(422);
    const column = await send("GET", `/projects/${project.id}/board?perColumn=lots`);
    expect(column.status).toBe(400);
  });
});

describe("S24-06 health", () => {
  it("answers without a caller", async () => {
    const { send } = await api({
      authenticate: async () => {
        throw new Error("health needs no caller");
      },
    });
    expect(await json(await send("GET", "/healthz"))).toEqual({ status: "ok" });
    expect(await json(await send("GET", "/readyz"))).toEqual({ status: "ready" });
    expect(await json(await send("GET", "/version"))).toEqual({ version: "9.9.9" });
  });

  it("says plainly that it is not ready when the database does not answer", async () => {
    const database = await scratchDatabase();
    const { createPool } = await import("../data/client");
    const down = createPool({
      url: database.url,
      migrateUrl: database.url,
      poolMax: 1,
      pooled: false,
      idleTransactionTimeoutMs: 30_000,
    });
    await database.drop(); // the database goes away under the pool
    await down.end().catch(() => undefined);
    const { send, onError } = await api({ pool: down });
    const response = await send("GET", "/readyz");
    expect(response.status).toBe(500);
    expect(JSON.stringify(await json(response))).not.toMatch(/pm_scratch|ECONN|database/i);
    expect(onError).toHaveBeenCalled();
  });
});

describe("S24-08 the single-user stand-in", () => {
  it("uses the demo's user, and makes one workspace even when the first requests arrive together", async () => {
    const scratch = await scratchDatabase();
    const { createPool, connectDirect } = await import("../data/client");
    const { migrate, readMigrations } = await import("../data/migrate");
    const { fileURLToPath } = await import("node:url");
    const direct = await connectDirect(scratch.url);
    await migrate(
      direct,
      await readMigrations(fileURLToPath(new URL("../../../migrations", import.meta.url))),
    );
    await direct.end();
    const own = createPool({
      url: scratch.url,
      migrateUrl: scratch.url,
      poolMax: 8,
      pooled: false,
      idleTransactionTimeoutMs: 30_000,
    });
    try {
      const authenticate = singleUserAuthenticator({ pool: own, newId });
      const callers = await Promise.all(Array.from({ length: 8 }, () => authenticate()));
      expect(new Set(callers.map((c) => c.workspaceId)).size).toBe(1);
      expect(callers[0]?.actorId).toBe(SINGLE_USER_ID);
      expect(SINGLE_USER_ID).toBe(DEMO_USER_ID);
      // A second authenticator (a restarted server) finds the same workspace.
      const again = await singleUserAuthenticator({ pool: own, newId })();
      expect(again.workspaceId).toBe(callers[0]?.workspaceId);
      const { rows } = await own.query("select count(*)::int as n from workspace");
      expect(rows[0].n).toBe(1);
    } finally {
      await own.end();
      await scratch.drop();
    }
  });
});

describe("S24-09 response headers", () => {
  it("carries a request id (a valid one sent in is kept), no-store and the stability header", async () => {
    const { send } = await api();
    const own = await send("GET", "/projects", { headers: { "x-request-id": "trace-12345678" } });
    expect(own.headers.get("x-request-id")).toBe("trace-12345678");
    expect(own.headers.get("cache-control")).toBe("no-store");
    expect(own.headers.get("x-api-stability")).toBe("unstable");
    const generated = await send("GET", "/projects", { headers: { "x-request-id": "bad id!" } });
    expect(generated.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    const problem = await send("GET", "/projects/NOPE", {
      headers: { "x-request-id": "trace-87654321" },
    });
    expect(problem.headers.get("x-request-id")).toBe("trace-87654321");
    expect((await json(problem)).requestId).toBe("trace-87654321");
  });
});
