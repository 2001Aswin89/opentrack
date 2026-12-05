import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";

import { loadDatabaseSettings } from "../config/database";
import { connectDirect, createPool, type Pool } from "../data/client";
import { migrate, readMigrations } from "../data/migrate";
import { scratchDatabase } from "../data/testing/database";
import { createApi, type ApiDeps } from "../http/api";
import { createTokenBucketLimiter } from "../http/rate-limit";

import { sessionAuthenticator } from "./authenticate";
import { ensureSetupToken } from "./setup-token";

/**
 * Members, invite links and permissions against a real database (docs/TEST-PLAN.md S61-02 to
 * S61-07). People are instance-wide, so these tests use a database of their own and start each
 * test from a new instance with its owner.
 */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
const START = new Date("2026-11-10T10:00:00Z").getTime();
const HOUR_MS = 3_600_000;
const PASSWORD = "a long enough passphrase";

let pool: Pool;
let drop: () => Promise<void>;
let nowMs = START;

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
    poolMax: 6,
    idleTransactionTimeoutMs: 30_000,
  });
});

afterAll(async () => {
  await pool.end();
  await drop();
});

beforeEach(async () => {
  nowMs = START;
  await pool.query("truncate app_user, session, instance_setting, workspace cascade");
});

const now = () => new Date(nowMs);
const json = async (response: Response) => (await response.json()) as Record<string, unknown>;

function instance(overrides: Partial<ApiDeps> = {}) {
  const handle = createApi({
    pool,
    authenticate: sessionAuthenticator({ pool, now }),
    now,
    newId,
    translate: t,
    trustProxy: false,
    version: "9.9.9",
    ...overrides,
  });
  return (
    method: string,
    path: string,
    init: { body?: unknown; session?: string; headers?: Record<string, string> } = {},
  ) =>
    handle(
      new Request(`http://app.test/api/v1${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          ...(init.session ? { cookie: `plotstead_session=${init.session}` } : {}),
          ...init.headers,
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
    );
}
type Send = ReturnType<typeof instance>;

function sessionOf(response: Response): string {
  const match = /plotstead_session=([^;]*)/.exec(response.headers.get("set-cookie") ?? "");
  if (!match?.[1]) throw new Error("No session cookie was set");
  return match[1];
}

/** A new instance with its owner signed in. */
async function withOwner(send: Send = instance()) {
  const token = (await ensureSetupToken(pool, {})) ?? "";
  const response = await send("POST", "/setup", {
    body: {
      setupToken: token,
      name: "Asha Menon",
      email: "owner@example.com",
      password: PASSWORD,
      workspaceName: "Malabar Bakes",
    },
  });
  expect(response.status).toBe(201);
  return { send, owner: sessionOf(response) };
}

/** A link's token, from the path the API gives once. */
async function invite(send: Send, session: string, role: "admin" | "member") {
  const response = await send("POST", "/invitations", { session, body: { role } });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { path: string; invitation: { id: string } };
  return { token: body.path.replace("/invite/", ""), id: body.invitation.id, path: body.path };
}

async function join(send: Send, token: string, email: string, name = "Ravi Kumar") {
  return send("POST", `/invite/${token}/accept`, { body: { name, email, password: PASSWORD } });
}

/** A member who joined with a link, and their session. */
async function member(send: Send, owner: string, role: "admin" | "member", email: string) {
  const { token } = await invite(send, owner, role);
  const response = await join(send, token, email, email.split("@")[0]);
  expect(response.status).toBe(201);
  return { session: sessionOf(response), id: String((await json(response)).userId) };
}

describe("S61-02 invite links", () => {
  it("keeps only the token's hash, lists pending links without tokens, and can revoke them", async () => {
    const { send, owner } = await withOwner();
    const link = await invite(send, owner, "member");
    expect(link.path).toMatch(/^\/invite\/[\w-]{43}$/);
    const { rows } = await pool.query("select token_hash, role from invitation");
    expect(rows).toEqual([
      { token_hash: createHash("sha256").update(link.token).digest("hex"), role: "member" },
    ]);

    const listed = await json(await send("GET", "/invitations", { session: owner }));
    expect(listed.data).toEqual([
      {
        id: link.id,
        role: "member",
        createdAt: new Date(START).toISOString(),
        expiresAt: new Date(START + 168 * HOUR_MS).toISOString(),
        createdBy: { id: expect.any(String), name: "Asha Menon" },
      },
    ]);
    expect(JSON.stringify(listed)).not.toContain(link.token);

    expect((await send("DELETE", `/invitations/${link.id}`, { session: owner })).status).toBe(204);
    expect((await json(await send("GET", "/invitations", { session: owner }))).data).toEqual([]);
    expect((await join(send, link.token, "late@example.com")).status).toBe(410);
  });

  it("works for INVITE_TTL_HOURS hours", async () => {
    const { owner } = await withOwner();
    const send = instance({ inviteTtlHours: 2 });
    const link = await invite(send, owner, "admin");
    nowMs = START + 2 * HOUR_MS + 1;
    const late = await send("GET", `/invite/${link.token}/status`);
    expect([late.status, (await json(late)).code]).toEqual([410, "invite_invalid"]);
  });

  it("is not for members to make, list or revoke", async () => {
    const { send, owner } = await withOwner();
    const someone = await member(send, owner, "member", "ravi@example.com");
    const link = await invite(send, owner, "member");
    for (const [method, path, body] of [
      ["POST", "/invitations", { role: "member" }],
      ["GET", "/invitations", undefined],
      ["DELETE", `/invitations/${link.id}`, undefined],
    ] as const) {
      const response = await send(method, path, { session: someone.session, body });
      expect([path, response.status, (await json(response)).code]).toEqual([
        path,
        403,
        "forbidden",
      ]);
    }
  });
});

describe("S61-03 what a link is for", () => {
  it("names the workspace and the role, and says the same for every link that does not work", async () => {
    const { send, owner } = await withOwner();
    const link = await invite(send, owner, "admin");
    expect(await json(await send("GET", `/invite/${link.token}/status`))).toEqual({
      workspaceName: "Malabar Bakes",
      role: "admin",
    });

    const used = await invite(send, owner, "member");
    await join(send, used.token, "used@example.com");
    const revoked = await invite(send, owner, "member");
    await send("DELETE", `/invitations/${revoked.id}`, { session: owner });
    for (const token of ["a".repeat(43), used.token, revoked.token]) {
      const response = await send("GET", `/invite/${token}/status`);
      expect([response.status, await json(response)]).toEqual([
        410,
        expect.objectContaining({ code: "invite_invalid" }),
      ]);
    }
  });

  it("limits asking and joining per address", async () => {
    const send = instance({
      rateLimiter: createTokenBucketLimiter({ now: () => 0, maxKeys: 100, idleMs: 60 * 60_000 }),
      rateLimits: { readPerMinute: 0, writePerMinute: 0, signInPerTenMinutes: 1 },
    });
    const ask = () =>
      send("GET", `/invite/${"a".repeat(43)}/status`, {
        headers: { "x-forwarded-for": "203.0.113.9" },
      });
    for (let i = 0; i < 5; i += 1) expect((await ask()).status).toBe(410);
    expect((await ask()).status).toBe(429);
  });
});

describe("S61-04 joining with a link", () => {
  it("makes the person with the link's role, signs them in and uses the link up", async () => {
    const { send, owner } = await withOwner();
    const link = await invite(send, owner, "admin");
    const joined = await join(send, link.token, "  Ravi@Example.com ");
    expect(joined.status).toBe(201);
    const me = await json(await send("GET", "/me", { session: sessionOf(joined) }));
    expect(me).toMatchObject({
      user: { name: "Ravi Kumar", email: "ravi@example.com" },
      workspace: { name: "Malabar Bakes" },
      role: "admin",
    });
    const again = await join(send, link.token, "other@example.com");
    expect([again.status, (await json(again)).code]).toEqual([410, "invite_invalid"]);
  });

  it("refuses an email already in use", async () => {
    const { send, owner } = await withOwner();
    const link = await invite(send, owner, "member");
    const taken = await join(send, link.token, "OWNER@example.com");
    expect([taken.status, await json(taken)]).toEqual([
      409,
      expect.objectContaining({
        code: "email_taken",
        errors: [{ path: "email", message: "email_taken" }],
      }),
    ]);
    // The link still works for someone else.
    expect((await join(send, link.token, "ravi@example.com")).status).toBe(201);
  });

  it("lets exactly one of two joins at once succeed", async () => {
    const { send, owner } = await withOwner();
    const link = await invite(send, owner, "member");
    const results = await Promise.all([
      join(send, link.token, "first@example.com"),
      join(send, link.token, "second@example.com"),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 410]);
    expect((await pool.query("select 1 from membership")).rowCount).toBe(2);
  });
});

describe("S61-05 members", () => {
  it("are listed for everyone, owner first", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    await member(send, owner, "admin", "anu@example.com");
    const listed = await json(await send("GET", "/members", { session: ravi.session }));
    expect(
      (listed.data as { name: string; email: string; role: string }[]).map((m) => [
        m.name,
        m.email,
        m.role,
      ]),
    ).toEqual([
      ["Asha Menon", "owner@example.com", "owner"],
      ["anu", "anu@example.com", "admin"],
      ["ravi", "ravi@example.com", "member"],
    ]);
  });

  it("change role and leave at an owner's or admin's hand, never the owner", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    const anu = await member(send, owner, "admin", "anu@example.com");
    const promoted = await send("PATCH", `/members/${ravi.id}`, {
      session: anu.session,
      body: { role: "admin" },
    });
    expect(await json(promoted)).toMatchObject({ id: ravi.id, role: "admin" });

    const ownerId = String(
      ((await json(await send("GET", "/me", { session: owner }))).user as { id: string }).id,
    );
    for (const [method, body] of [
      ["PATCH", { role: "member" }],
      ["DELETE", undefined],
    ] as const) {
      const response = await send(method, `/members/${ownerId}`, { session: anu.session, body });
      expect([response.status, (await json(response)).code]).toEqual([409, "last_owner"]);
    }
    const ownerRole = await send("PATCH", `/members/${ownerId}`, {
      session: anu.session,
      body: { role: "owner" },
    });
    expect(ownerRole.status).toBe(422);
  });

  it("removed, lose their sessions and their tasks' assignment, while their work stays", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    const project = await json(
      await send("POST", "/projects", { session: owner, body: { name: "Website" } }),
    );
    const task = await json(
      await send("POST", "/tasks", {
        session: ravi.session,
        body: { projectId: project.id, title: "Menu page", assigneeId: ravi.id },
      }),
    );
    await send("POST", `/tasks/${task.id}/comments`, {
      session: ravi.session,
      body: { body: "On it" },
    });

    expect((await send("DELETE", `/members/${ravi.id}`, { session: owner })).status).toBe(204);
    expect((await send("GET", "/me", { session: ravi.session })).status).toBe(401);
    expect((await pool.query("select 1 from session where user_id = $1", [ravi.id])).rowCount).toBe(
      0,
    );
    const after = await json(await send("GET", `/tasks/${task.id}`, { session: owner }));
    expect(after).toMatchObject({ title: "Menu page", assigneeId: null });
    const comments = await json(
      await send("GET", `/tasks/${task.id}/comments`, { session: owner }),
    );
    expect(comments.data).toEqual([expect.objectContaining({ body: "On it", authorId: ravi.id })]);
  });
});

describe("S61-06 the API enforces the permission table", () => {
  it("keeps a member to tasks, labels and comments", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    const project = await json(
      await send("POST", "/projects", { session: owner, body: { name: "Website" } }),
    );
    const statuses = (await json(await send("GET", `/projects/${project.id}`, { session: owner })))
      .statuses as { id: string }[];
    const as = (method: string, path: string, body?: unknown) =>
      send(method, path, { session: ravi.session, body });

    for (const [method, path, body] of [
      ["POST", "/projects", { name: "Mine" }],
      ["PATCH", `/projects/${project.id}`, { name: "Renamed", version: 1 }],
      ["POST", `/projects/${project.id}/archive`, undefined],
      ["POST", `/projects/${project.id}/statuses`, { name: "Review", category: "active" }],
      ["DELETE", `/statuses/${statuses[0]?.id}`, { moveTo: statuses[1]?.id }],
      ["GET", "/export", undefined],
      ["PATCH", `/members/${ravi.id}`, { role: "admin" }],
    ] as const) {
      const response = await as(method, path, body);
      expect([path, response.status]).toEqual([path, 403]);
    }

    const task = await json(
      await as("POST", "/tasks", { projectId: project.id, title: "Menu page" }),
    );
    expect(task.key).toBe(`${project.key}-1`);
    expect((await as("PATCH", `/tasks/${task.id}`, { priority: 3 })).status).toBe(200);
    expect((await as("POST", "/labels", { name: "Design" })).status).toBe(201);
    expect((await as("POST", `/tasks/${task.id}/comments`, { body: "Done" })).status).toBe(201);
    expect((await as("GET", "/members")).status).toBe(200);
  });

  it("lets an admin delete others' comments, and a member only their own", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    const anu = await member(send, owner, "admin", "anu@example.com");
    const project = await json(
      await send("POST", "/projects", { session: owner, body: { name: "Website" } }),
    );
    const task = await json(
      await send("POST", "/tasks", {
        session: owner,
        body: { projectId: project.id, title: "Logo" },
      }),
    );
    const comment = async (session: string, body: string) =>
      json(await send("POST", `/tasks/${task.id}/comments`, { session, body: { body } }));
    const owners = await comment(owner, "From the owner");
    const ravis = await comment(ravi.session, "From Ravi");

    const byMember = await send("DELETE", `/comments/${owners.id}`, { session: ravi.session });
    expect(byMember.status).toBe(403);
    expect((await send("DELETE", `/comments/${ravis.id}`, { session: anu.session })).status).toBe(
      204,
    );
    // Editing stays the author's, whoever moderates.
    const edit = await send("PATCH", `/comments/${owners.id}`, {
      session: anu.session,
      body: { body: "Changed" },
    });
    expect(edit.status).toBe(403);
  });
});

describe("S61-07 assignees are members", () => {
  it("assigns a task to any member and to nobody else", async () => {
    const { send, owner } = await withOwner();
    const ravi = await member(send, owner, "member", "ravi@example.com");
    const project = await json(
      await send("POST", "/projects", { session: owner, body: { name: "Website" } }),
    );
    const assigned = await send("POST", "/tasks", {
      session: owner,
      body: { projectId: project.id, title: "Menu page", assigneeId: ravi.id },
    });
    expect(await json(assigned)).toMatchObject({ assigneeId: ravi.id });
    const stranger = await send("POST", "/tasks", {
      session: owner,
      body: {
        projectId: project.id,
        title: "Other",
        assigneeId: "00000000-0000-7000-8000-00000000abcd",
      },
    });
    expect([stranger.status, await json(stranger)]).toEqual([
      422,
      expect.objectContaining({ errors: [{ path: "assigneeId", message: "not_a_member" }] }),
    ]);
  });
});
