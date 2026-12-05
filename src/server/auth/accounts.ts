import { AppError } from "@/shared/errors";
import {
  ChangePasswordInputSchema,
  SetupInputSchema,
  SignInInputSchema,
  type ChangePasswordInput,
  type SetupInput,
  type SignInInput,
  type SetupStatus,
} from "@/shared/schemas/auth";
import { parseOrThrow } from "@/shared/validation";
import type { Role } from "@/shared/schemas/member";

import type { Pool } from "../data/client";
import { withTx, type Db } from "../data/tx";
import { SINGLE_USER_ID } from "../tenancy/single-user";

import { SESSION_DAYS } from "./cookies";
import { decoyHash, hashPassword, verifyPassword } from "./password";
import { forgetSetupToken, isSetupToken, needsSetup, withSetupLock } from "./setup-token";
import { hashToken, newToken } from "./tokens";

/**
 * Accounts and sessions (ADR 0009, LLD-backend 4.2 and 5.1; TEST-PLAN S58-03 to S58-06): first-run
 * setup, signing in and out, finding who a session belongs to, and changing a password. Nothing
 * else reads the user, membership or session tables.
 */

const DAY_MS = 86_400_000;
const SESSION_MS = SESSION_DAYS * DAY_MS;
/** A session's end moves forward on use, but at most once a day, to keep reads cheap. */
const TOUCH_AFTER_MS = DAY_MS;

export type { Role };

/** The signed-in person and their workspace (LLD-backend 5.2). */
export type Principal = {
  userId: string;
  name: string;
  email: string;
  workspaceId: string;
  role: Role;
};

type Clock = { now: () => Date };

export async function startSession(db: Db, userId: string, now: Date): Promise<string> {
  const token = newToken();
  await db.query(
    `insert into session (token_hash, user_id, created_at, last_used_at, expires_at)
     values ($1, $2, $3, $3, $4)`,
    [hashToken(token), userId, now, new Date(now.getTime() + SESSION_MS)],
  );
  return token;
}

export async function setupStatus(pool: Pool): Promise<SetupStatus> {
  // A token is always required (R12), whether configured or made at start.
  return { needsSetup: await needsSetup(pool), requiresToken: true };
}

/** "Malabar Bakes" -> "malabar-bakes"; something valid for the workspace's slug check. */
export function slugFor(name: string): string {
  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : "workspace";
}

/**
 * First-run setup (LLD-backend 4.2): checks the token, makes the owner and the workspace, signs
 * the owner in and forgets the token, all in one transaction under the setup lock, so of two
 * setups at once exactly one succeeds. An instance used before sign-in keeps its workspace and
 * its tasks: the owner takes the id the single-user stand-in used, so "assigned to me" and history
 * still point at them.
 */
export async function setup(
  pool: Pool,
  input: SetupInput,
  options: Clock & { newId: () => string; configuredToken?: string },
): Promise<{ token: string; userId: string; workspaceId: string }> {
  const data = parseOrThrow(SetupInputSchema, input);
  return withSetupLock(pool, async (db) => {
    if (!(await needsSetup(db))) throw new AppError("setup_completed", "Already set up");
    if (!(await isSetupToken(db, data.setupToken, options.configuredToken))) {
      throw new AppError("invalid_setup_token", "Wrong setup token", [
        { path: "setupToken", message: "invalid_setup_token" },
      ]);
    }
    // Hashed only once the token is right, so wrong guesses cost the server nothing.
    const passwordHash = await hashPassword(data.password);
    const now = options.now();
    const existing = await db.query<{ id: string }>(
      "select id from workspace order by created_at, id limit 1",
    );
    let workspaceId = existing.rows[0]?.id;
    if (workspaceId) {
      await db.query("update workspace set name = $2, updated_at = $3 where id = $1", [
        workspaceId,
        data.workspaceName,
        now,
      ]);
    } else {
      workspaceId = options.newId();
      await db.query("insert into workspace (id, name, slug) values ($1, $2, $3)", [
        workspaceId,
        data.workspaceName,
        slugFor(data.workspaceName),
      ]);
    }
    const userId = SINGLE_USER_ID;
    await db.query(
      `insert into app_user (id, email, name, password_hash, created_at, updated_at)
       values ($1, $2, $3, $4, $5, $5)`,
      [userId, data.email, data.name, passwordHash, now],
    );
    await db.query(
      "insert into membership (workspace_id, user_id, role, created_at) values ($1, $2, 'owner', $3)",
      [workspaceId, userId, now],
    );
    await forgetSetupToken(db);
    const token = await startSession(db, userId, now);
    return { token, userId, workspaceId };
  });
}

const wrongCredentials = () => new AppError("invalid_credentials", "Wrong email or password");

/**
 * Signs in with an email and password and returns the new session's token. A wrong password and
 * an unknown email get the same answer after the same work, so the answer reveals no accounts.
 */
export async function signIn(pool: Pool, input: SignInInput, options: Clock): Promise<string> {
  const data = parseOrThrow(SignInInputSchema, input);
  const { rows } = await pool.query<{ id: string; password_hash: string }>(
    "select id, password_hash from app_user where email = $1",
    [data.email],
  );
  const user = rows[0];
  const matches = await verifyPassword(data.password, user?.password_hash ?? (await decoyHash()));
  if (!user || !matches) throw wrongCredentials();
  return withTx(pool, (db) => startSession(db, user.id, options.now()));
}

/** Who a session token belongs to, or null if it is unknown or ended. Moves the end forward. */
export async function findSession(
  pool: Pool,
  token: string,
  options: Clock,
): Promise<Principal | null> {
  const now = options.now();
  const tokenHash = hashToken(token);
  const { rows } = await pool.query<{
    user_id: string;
    name: string;
    email: string;
    workspace_id: string;
    role: Role;
    last_used_at: Date;
  }>(
    `select s.user_id, u.name, u.email::text as email, m.workspace_id, m.role, s.last_used_at
       from session s
       join app_user u on u.id = s.user_id
       join membership m on m.user_id = s.user_id
       join workspace w on w.id = m.workspace_id and w.status = 'active'
      where s.token_hash = $1 and s.expires_at > $2
      order by m.created_at
      limit 1`,
    [tokenHash, now],
  );
  const row = rows[0];
  if (!row) return null;
  if (now.getTime() - row.last_used_at.getTime() > TOUCH_AFTER_MS) {
    await pool.query(
      "update session set last_used_at = $2, expires_at = $3 where token_hash = $1",
      [tokenHash, now, new Date(now.getTime() + SESSION_MS)],
    );
  }
  return {
    userId: row.user_id,
    name: row.name,
    email: row.email,
    workspaceId: row.workspace_id,
    role: row.role,
  };
}

export async function signOut(pool: Pool, token: string): Promise<void> {
  await pool.query("delete from session where token_hash = $1", [hashToken(token)]);
}

/**
 * A new password, given the current one. Every other session of the person ends, so a password
 * changed because it leaked also signs out whoever used it; this browser stays signed in.
 */
export async function changePassword(
  pool: Pool,
  userId: string,
  currentToken: string,
  input: ChangePasswordInput,
  options: Clock,
): Promise<void> {
  const data = parseOrThrow(ChangePasswordInputSchema, input);
  const { rows } = await pool.query<{ password_hash: string }>(
    "select password_hash from app_user where id = $1",
    [userId],
  );
  const stored = rows[0]?.password_hash;
  if (!stored || !(await verifyPassword(data.currentPassword, stored))) {
    throw new AppError("validation_failed", "Wrong current password", [
      { path: "currentPassword", message: "invalid_credentials" },
    ]);
  }
  const passwordHash = await hashPassword(data.newPassword);
  await withTx(pool, async (db) => {
    await db.query("update app_user set password_hash = $2, updated_at = $3 where id = $1", [
      userId,
      passwordHash,
      options.now(),
    ]);
    await db.query("delete from session where user_id = $1 and token_hash <> $2", [
      userId,
      hashToken(currentToken),
    ]);
  });
}
