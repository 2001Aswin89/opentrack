import { describe, expect, it } from "vitest";

import { loadServerSettings } from "./server";

/** Server settings (docs/TEST-PLAN.md S30-01, S58-03). */

describe("S30-01 server settings", () => {
  it("default to no proxy and migrations at start", () => {
    expect(loadServerSettings({})).toEqual({
      trustProxy: false,
      migrateOnBoot: true,
      setupToken: undefined,
      inviteTtlHours: 168,
    });
  });

  it("read true and false, and list every bad value together", () => {
    expect(loadServerSettings({ TRUST_PROXY: "true", MIGRATE_ON_BOOT: "false" })).toEqual({
      trustProxy: true,
      migrateOnBoot: false,
      setupToken: undefined,
      inviteTtlHours: 168,
    });
    expect(() => loadServerSettings({ TRUST_PROXY: "yes", MIGRATE_ON_BOOT: "1" })).toThrow(
      "Invalid server settings:\n  - TRUST_PROXY must be true or false.\n  - MIGRATE_ON_BOOT must be true or false.",
    );
  });
});

describe("S58-03 the setup token setting", () => {
  it("is optional, and when set needs at least 16 characters", () => {
    expect(loadServerSettings({ SETUP_TOKEN: "  " }).setupToken).toBeUndefined();
    expect(loadServerSettings({ SETUP_TOKEN: "a-long-enough-token" }).setupToken).toBe(
      "a-long-enough-token",
    );
    expect(() => loadServerSettings({ SETUP_TOKEN: "short" })).toThrow(
      "SETUP_TOKEN must be at least 16 characters.",
    );
  });
});

describe("S61-02 how long an invite link works", () => {
  it("is a week unless INVITE_TTL_HOURS says 1 to 720 hours", () => {
    expect(loadServerSettings({ INVITE_TTL_HOURS: "24" }).inviteTtlHours).toBe(24);
    for (const bad of ["0", "721", "1.5", "soon"]) {
      expect(() => loadServerSettings({ INVITE_TTL_HOURS: bad })).toThrow(
        "INVITE_TTL_HOURS must be a whole number from 1 to 720.",
      );
    }
  });
});
