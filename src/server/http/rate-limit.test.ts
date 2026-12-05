import { describe, expect, it } from "vitest";

import { loadRateLimitSettings } from "../config/rate-limits";

import { createTokenBucketLimiter } from "./rate-limit";

/** Rate limits (docs/TEST-PLAN.md S26-01, S26-03). */

const RULE = { limit: 3, perMs: 60_000 };

function limiter(maxKeys = 100) {
  const clock = { at: 1_000_000 };
  return {
    clock,
    limiter: createTokenBucketLimiter({ now: () => clock.at, maxKeys, idleMs: 900_000 }),
  };
}

describe("S26-01 token buckets", () => {
  it("lets the limit through, then says how long to wait, and refills with time", () => {
    const { clock, limiter: l } = limiter();
    for (let i = 0; i < 3; i++) expect(l.take("a", RULE)).toEqual({ allowed: true });
    expect(l.take("a", RULE)).toEqual({ allowed: false, retryAfterSeconds: 20 });
    clock.at += 20_000;
    expect(l.take("a", RULE)).toEqual({ allowed: true });
    expect(l.take("a", RULE).allowed).toBe(false);
  });

  it("keeps keys apart", () => {
    const { limiter: l } = limiter();
    for (let i = 0; i < 3; i++) l.take("a", RULE);
    expect(l.take("a", RULE).allowed).toBe(false);
    expect(l.take("b", RULE).allowed).toBe(true);
  });

  it("never holds more than its maximum, and forgets what has gone idle", () => {
    const { clock, limiter: l } = limiter(2);
    for (let i = 0; i < 3; i++) l.take("a", RULE);
    l.take("b", RULE);
    l.take("c", RULE); // evicts the oldest ("a"), which starts again full
    expect(l.take("a", RULE)).toEqual({ allowed: true });

    clock.at += 1_000_000;
    for (let i = 0; i < 3; i++) l.take("d", RULE);
    clock.at += 1_000_000;
    expect(l.take("d", RULE)).toEqual({ allowed: true });
  });
});

describe("S26-03 rate limit settings", () => {
  it("defaults, reads the environment, and rejects bad values", () => {
    expect(loadRateLimitSettings({})).toEqual({
      readPerMinute: 600,
      writePerMinute: 120,
      exportPerMinute: 1,
      signInPerTenMinutes: 10,
    });
    expect(
      loadRateLimitSettings({ RATE_LIMIT_READ_PER_MIN: "5", RATE_LIMIT_WRITE_PER_MIN: "0" }),
    ).toMatchObject({ readPerMinute: 5, writePerMinute: 0 });
    expect(() => loadRateLimitSettings({ RATE_LIMIT_READ_PER_MIN: "many" })).toThrow(
      /RATE_LIMIT_READ_PER_MIN/,
    );
    expect(() => loadRateLimitSettings({ RATE_LIMIT_WRITE_PER_MIN: "-1" })).toThrow(
      /RATE_LIMIT_WRITE_PER_MIN/,
    );
  });
});
