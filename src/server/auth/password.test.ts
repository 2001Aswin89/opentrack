import { describe, expect, it } from "vitest";

import { decoyHash, hashPassword, verifyPassword } from "./password";

// A cheap cost keeps the tests fast; the format and checks are the same at any cost.
const CHEAP = { N: 2 ** 10, r: 8, p: 1 };

describe("S58-01 password hashing", () => {
  it("stores a scrypt hash that names its cost, with a new salt each time", async () => {
    const first = await hashPassword("correct horse battery", CHEAP);
    const second = await hashPassword("correct horse battery", CHEAP);
    expect(first).toMatch(/^scrypt\$1024\$8\$1\$[\w-]+\$[\w-]{43}$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain("correct horse");
  });

  it("matches the right password only", async () => {
    const stored = await hashPassword("correct horse battery", CHEAP);
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
    expect(await verifyPassword("Correct horse battery", stored)).toBe(false);
    expect(await verifyPassword("", stored)).toBe(false);
  });

  it("uses the cost written in the hash, so older hashes keep working", async () => {
    const older = await hashPassword("pass phrase one", { N: 2 ** 11, r: 8, p: 1 });
    expect(await verifyPassword("pass phrase one", older)).toBe(true);
  });

  it("matches nothing against an unreadable or tampered hash", async () => {
    const stored = await hashPassword("pass phrase one", CHEAP);
    for (const bad of [
      "",
      "plain",
      stored.replace("scrypt", "bcrypt"),
      stored.replace("$1024$", "$1000$"),
      stored.replace("$1024$", "$1073741824$"),
      stored.slice(0, -4),
    ]) {
      expect(await verifyPassword("pass phrase one", bad)).toBe(false);
    }
  });

  it("has a decoy hash for unknown emails that matches nothing typed", async () => {
    const decoy = await decoyHash();
    expect(decoy).toMatch(/^scrypt\$32768\$8\$3\$/);
    expect(await verifyPassword("anything", decoy)).toBe(false);
  });
});
