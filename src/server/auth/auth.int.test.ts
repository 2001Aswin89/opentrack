import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { t } from "@/lib/i18n";
import { newId } from "@/shared/ids";

import { loadDatabaseSettings } from "../config/database";
import { loadMaintenanceSettings } from "../config/maintenance";
import { connectDirect, createPool, type Pool } from "../data/client";
import { migrate, readMigrations } from "../data/migrate";
import { addProject, addWorkspace, scratchDatabase } from "../data/testing/database";
import { createApi, type ApiDeps } from "../http/api";
import { createTokenBucketLimiter } from "../http/rate-limit";
import { runMaintenance } from "../maintenance/runner";
import { SINGLE_USER_ID } from "../tenancy/single-user";

import { announceSetupToken } from "./announce";
import { sessionAuthenticator } from "./authenticate";
import { ensureSetupToken, rotateSetupToken } from "./setup-token";

/**
 * Sign-in against a real database (docs/TEST-PLAN.md S58-03 to S58-08). Setup is instance-wide,
 * so these tests use a database of their own and start each test from a new instance.
 */

const MIGRATIONS_DIR = fileURLToPath(new URL("../../../migrations", import.meta.url));
const START = new Date("2026-11-10T10:00:00Z").getTime();
const DAY_MS = 86_400_000;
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
  const send = (
    method: string,
    path: string,
    init: { body?: unknown; session?: string; headers?: Record<string, string> } = {},
  ) =>
    handle(
      new Request(`http://app.test/api/v1${path}`, {
        method,
        headers: {
          "content-type": "application/json",
          ...(init.session ? { cookie: `opentrack_session=${init.session}` } : {}),
          ...init.headers,
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      }),
    );
  return { send };
}

/** The session token a response set. */
function sessionOf(response: Response): string {
  const match = /opentrack_session=([^;]*)/.exec(response.headers.get("set-cookie") ?? "");
  if (!match?.[1]) throw new Error("No session cookie was set");
  return match[1];
}

const owner = (setupToken: string) => ({
  setupToken,
  name: "Asha Menon",
  email: "Owner@Example.com",
  password: PASSWORD,
  workspaceName: "Malabar Bakes",
});

/** A set-up instance and the owner's session. */
async function setUp(api = instance()) {
  const token = await ensureSetupToken(pool, {});
  const response = await api.send("POST", "/setup", { body: owner(token ?? "") });
  expect(response.status).toBe(201);
  return { api, session: sessionOf(response) };
}

describe("S58-03 a new instance and its setup token", () => {
  it("says it needs setup and a token", async () => {
    const response = await instance().send("GET", "/setup/status");
    expect(await json(response)).toEqual({ needsSetup: true, requiresToken: true });
  });

  it("makes the token once, keeps only its hash, and prints it once with where to use it", async () => {
    const lines: string[] = [];
    await announceSetupToken(pool, { log: (line) => lines.push(line) });
    const token = lines.map((line) => line.trim()).find((line) => /^[\w-]{43}$/.test(line));
    expect(token).toBeDefined();
    expect(lines.join("\n")).toMatch(/Open \/app on this server/);
    const { rows } = await pool.query("select value from instance_setting");
    expect(rows).toEqual([
      {
        value: createHash("sha256")
          .update(token ?? "")
          .digest("hex"),
      },
    ]);

    const again: string[] = [];
    await announceSetupToken(pool, { log: (line) => again.push(line) });
    expect(again).toEqual([]);
  });

  it("uses SETUP_TOKEN instead when it is set, and makes none", async () => {
    expect(await ensureSetupToken(pool, { configured: "configured-token-1234" })).toBeNull();
    expect((await pool.query("select 1 from instance_setting")).rowCount).toBe(0);
    const api = instance({ setupToken: "configured-token-1234" });
    const response = await api.send("POST", "/setup", { body: owner("configured-token-1234") });
    expect(response.status).toBe(201);
  });
});

describe("S58-04 first-run setup", () => {
  it("refuses a wrong token, and missing or short fields", async () => {
    await ensureSetupToken(pool, {});
    const api = instance();
    const wrong = await api.send("POST", "/setup", { body: owner("not-the-token") });
    expect(wrong.status).toBe(403);
    expect(await json(wrong)).toMatchObject({
      code: "invalid_setup_token",
      errors: [{ path: "setupToken", message: "invalid_setup_token" }],
    });

    const empty = await api.send("POST", "/setup", { body: {} });
    expect(empty.status).toBe(422);
    const short = await api.send("POST", "/setup", {
      body: { ...owner("x"), password: "short" },
    });
    expect(await json(short)).toMatchObject({
      code: "validation_failed",
      errors: [expect.objectContaining({ path: "password" })],
    });
    expect((await pool.query("select 1 from app_user")).rowCount).toBe(0);
  });

  it("makes the owner and the workspace, signs in and forgets the token", async () => {
    const { api, session } = await setUp();
    const me = await json(await api.send("GET", "/me", { session }));
    expect(me).toEqual({
      user: { id: SINGLE_USER_ID, name: "Asha Menon", email: "owner@example.com" },
      workspace: { id: expect.any(String), name: "Malabar Bakes" },
      role: "owner",
    });
    expect((await pool.query("select 1 from instance_setting")).rowCount).toBe(0);
    const { rows } = await pool.query("select slug::text as slug from workspace");
    expect(rows).toEqual([{ slug: "malabar-bakes" }]);
  });

  it("keeps a workspace made before sign-in, with its projects, and names it", async () => {
    const workspaceId = await addWorkspace(pool, "OpenTrack");
    await addProject(pool, workspaceId, "WEB");
    const { api, session } = await setUp();
    const me = await json(await api.send("GET", "/me", { session }));
    expect(me.workspace).toEqual({ id: workspaceId, name: "Malabar Bakes" });
    const projects = await json(await api.send("GET", "/projects", { session }));
    expect(projects.data).toEqual([expect.objectContaining({ key: "WEB" })]);
    expect((await pool.query("select 1 from workspace")).rowCount).toBe(1);
  });

  it("answers setup_completed afterwards", async () => {
    const { api } = await setUp();
    const again = await api.send("POST", "/setup", { body: owner("anything") });
    expect([again.status, (await json(again)).code]).toEqual([409, "setup_completed"]);
    expect(await json(await api.send("GET", "/setup/status"))).toEqual({
      needsSetup: false,
      requiresToken: true,
    });
  });

  it("lets exactly one of two setups at once succeed", async () => {
    const token = (await ensureSetupToken(pool, {})) ?? "";
    const api = instance();
    const results = await Promise.all([
      api.send("POST", "/setup", { body: owner(token) }),
      api.send("POST", "/setup", { body: { ...owner(token), email: "other@example.com" } }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await pool.query("select 1 from app_user")).rowCount).toBe(1);
  });
});

describe("S58-05 signing in, and routes that need it", () => {
  it("signs in with the email in any case, and says the same for a wrong password or email", async () => {
    const { api } = await setUp();
    const signedIn = await api.send("POST", "/auth/sign-in", {
      body: { email: "  OWNER@example.COM ", password: PASSWORD },
    });
    expect(signedIn.status).toBe(204);
    expect(signedIn.headers.get("set-cookie")).toMatch(
      /^opentrack_session=[\w-]{43}; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax$/,
    );
    expect((await api.send("GET", "/me", { session: sessionOf(signedIn) })).status).toBe(200);

    const wrongPassword = await api.send("POST", "/auth/sign-in", {
      body: { email: "owner@example.com", password: "not the password" },
    });
    const unknown = await api.send("POST", "/auth/sign-in", {
      body: { email: "nobody@example.com", password: PASSWORD },
    });
    for (const response of [wrongPassword, unknown]) {
      expect(response.status).toBe(401);
      expect(response.headers.get("set-cookie")).toBeNull();
      expect(await json(response)).toMatchObject({ code: "invalid_credentials" });
    }
  });

  it("refuses every other route without a session", async () => {
    const { api } = await setUp();
    for (const [method, path] of [
      ["GET", "/me"],
      ["GET", "/projects"],
      ["POST", "/projects"],
      ["GET", "/export"],
      ["GET", "/tasks/upcoming?today=2026-11-10"],
      ["PUT", "/me/password"],
    ] as const) {
      const response = await api.send(method, path, { body: method === "GET" ? undefined : {} });
      expect([path, response.status]).toEqual([path, 401]);
      expect(await json(response)).toMatchObject({ code: "unauthenticated" });
    }
    const forged = await api.send("GET", "/me", { session: "a".repeat(43) });
    expect(forged.status).toBe(401);
    for (const path of ["/healthz", "/version", "/openapi.json", "/setup/status"]) {
      expect([path, (await api.send("GET", path)).status]).toEqual([path, 200]);
    }
  });
});

describe("S58-06 sessions", () => {
  it("stores only a hash of the token", async () => {
    const { session } = await setUp();
    const { rows } = await pool.query<{ token_hash: string }>("select token_hash from session");
    expect(rows).toEqual([{ token_hash: createHash("sha256").update(session).digest("hex") }]);
  });

  it("ends 30 days after the last use, and use more than a day later moves the end", async () => {
    const { api, session } = await setUp();
    nowMs = START + 2 * DAY_MS;
    expect((await api.send("GET", "/me", { session })).status).toBe(200);
    nowMs = START + 31 * DAY_MS; // past the first end, before the moved one
    expect((await api.send("GET", "/me", { session })).status).toBe(200);
    nowMs = START + 62 * DAY_MS; // 31 days after that use
    expect((await api.send("GET", "/me", { session })).status).toBe(401);
  });

  it("ends on sign-out, which clears the cookie", async () => {
    const { api, session } = await setUp();
    const out = await api.send("POST", "/auth/sign-out", { session });
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toMatch(/^opentrack_session=; Path=\/; Max-Age=0;/);
    expect((await api.send("GET", "/me", { session })).status).toBe(401);
    // Signing out without a session is harmless.
    expect((await api.send("POST", "/auth/sign-out")).status).toBe(204);
  });

  it("changes the password given the current one, and ends the other sessions", async () => {
    const { api, session } = await setUp();
    const other = sessionOf(
      await api.send("POST", "/auth/sign-in", {
        body: { email: "owner@example.com", password: PASSWORD },
      }),
    );
    const wrong = await api.send("PUT", "/me/password", {
      session,
      body: { currentPassword: "not it", newPassword: "another long passphrase" },
    });
    expect(wrong.status).toBe(422);
    expect(await json(wrong)).toMatchObject({ errors: [{ path: "currentPassword" }] });

    const changed = await api.send("PUT", "/me/password", {
      session,
      body: { currentPassword: PASSWORD, newPassword: "another long passphrase" },
    });
    expect(changed.status).toBe(204);
    expect((await api.send("GET", "/me", { session })).status).toBe(200);
    expect((await api.send("GET", "/me", { session: other })).status).toBe(401);
    const signIn = (password: string) =>
      api.send("POST", "/auth/sign-in", { body: { email: "owner@example.com", password } });
    expect((await signIn(PASSWORD)).status).toBe(401);
    expect((await signIn("another long passphrase")).status).toBe(204);
  });

  it("are removed by maintenance once ended", async () => {
    const { api } = await setUp();
    nowMs = START + 10 * DAY_MS;
    await api.send("POST", "/auth/sign-in", {
      body: { email: "owner@example.com", password: PASSWORD },
    });
    const result = await runMaintenance({
      pool,
      settings: loadMaintenanceSettings({}),
      now: () => new Date(START + 35 * DAY_MS),
      only: "sessions",
    });
    expect(result).toMatchObject({ ran: true, counts: { sessions: 1 } });
    expect((await pool.query("select 1 from session")).rowCount).toBe(1);
  });
});

describe("S58-07 limits on guessing", () => {
  const limited = (signInPerTenMinutes: number) =>
    instance({
      rateLimiter: createTokenBucketLimiter({ now: () => 0, maxKeys: 100, idleMs: 60 * 60_000 }),
      rateLimits: { readPerMinute: 0, writePerMinute: 0, signInPerTenMinutes },
    });
  const tryPassword = (api: ReturnType<typeof instance>, email: string) =>
    api.send("POST", "/auth/sign-in", {
      body: { email, password: "a wrong guess" },
      headers: { "x-forwarded-for": "203.0.113.7" },
    });

  it("allows 10 tries per email in 10 minutes, then says to wait", async () => {
    const api = limited(10);
    for (let i = 0; i < 10; i += 1) {
      expect((await tryPassword(api, "owner@example.com")).status).toBe(401);
    }
    const refused = await tryPassword(api, "OWNER@example.com");
    expect(refused.status).toBe(429);
    expect(refused.headers.get("retry-after")).toBe("60");
    expect((await tryPassword(api, "someone@example.com")).status).toBe(401);
  });

  it("allows each address five times as many tries across all emails", async () => {
    const api = limited(2);
    for (let i = 0; i < 10; i += 1) {
      expect((await tryPassword(api, `person${i}@example.com`)).status).toBe(401);
    }
    expect((await tryPassword(api, "person99@example.com")).status).toBe(429);
  });

  it("counts setup tries too", async () => {
    await ensureSetupToken(pool, {});
    const api = limited(1);
    const attempt = () =>
      api.send("POST", "/setup", {
        body: owner("a wrong token"),
        headers: { "x-forwarded-for": "203.0.113.7" },
      });
    expect((await attempt()).status).toBe(403);
    expect((await attempt()).status).toBe(429);
  });
});

describe("S58-08 a new setup token", () => {
  it("replaces the old one, and is refused once set up", async () => {
    const first = (await ensureSetupToken(pool, {})) ?? "";
    const second = (await rotateSetupToken(pool)) ?? "";
    expect(second).not.toBe(first);
    const api = instance();
    expect((await api.send("POST", "/setup", { body: owner(first) })).status).toBe(403);
    expect((await api.send("POST", "/setup", { body: owner(second) })).status).toBe(201);
    expect(await rotateSetupToken(pool)).toBeNull();
  });
});
