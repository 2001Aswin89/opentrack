import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Password hashing (ADR 0009; TEST-PLAN S58-01) with Node's own scrypt, so sign-in needs no
 * native module. The cost is one of OWASP's scrypt settings (N=2^15, r=8, p=3: about 32 MiB and a
 * few tens of milliseconds per hash), small enough for a 1 GB server, and is written into each
 * hash, so it can be raised later without breaking stored passwords.
 *
 * This file imports no path aliases (the command line uses it).
 */

type Cost = { N: number; r: number; p: number };

export const PASSWORD_COST: Cost = { N: 2 ** 15, r: 8, p: 3 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;
const PREFIX = "scrypt";
/** Typed the same way on any keyboard: "ﬁ" and "fi" are one password. */
const UNICODE_FORM = "NFKC";

function derive(typed: string, salt: Buffer, cost: Cost): Promise<Buffer> {
  // scrypt needs 128 * N * r bytes; Node's default ceiling (32 MiB) is just below that here.
  const options: ScryptOptions = { ...cost, maxmem: 256 * cost.N * cost.r };
  const normalised = typed.normalize(UNICODE_FORM);
  return new Promise((resolve, reject) =>
    scrypt(normalised, salt, KEY_BYTES, options, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );
}

/** "scrypt$N$r$p$salt$hash", salt and hash in base64url. */
export async function hashPassword(password: string, cost: Cost = PASSWORD_COST): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, cost);
  return [
    PREFIX,
    cost.N,
    cost.r,
    cost.p,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

function parse(stored: string): { cost: Cost; salt: Buffer; key: Buffer } | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== PREFIX) return null;
  const [N, r, p] = parts.slice(1, 4).map(Number) as [number, number, number];
  const valid = [N, r, p].every((value) => Number.isInteger(value) && value > 0);
  // A power of two, and not so large that checking one password could exhaust the server.
  if (!valid || (N & (N - 1)) !== 0 || N > 2 ** 20 || r > 32 || p > 16) return null;
  const salt = Buffer.from(parts[4] ?? "", "base64url");
  const key = Buffer.from(parts[5] ?? "", "base64url");
  if (salt.length === 0 || key.length !== KEY_BYTES) return null;
  return { cost: { N, r, p }, salt, key };
}

/** Whether the password matches; an unreadable hash matches nothing. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed) return false;
  const key = await derive(password, parsed.salt, parsed.cost);
  return timingSafeEqual(key, parsed.key);
}

/**
 * A hash to check against when the email is unknown, so a wrong email takes as long as a wrong
 * password and the answer does not reveal which accounts exist.
 */
let decoy: Promise<string> | undefined;
export function decoyHash(): Promise<string> {
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  return decoy;
}
