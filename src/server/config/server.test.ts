import { describe, expect, it } from "vitest";

import { loadServerSettings } from "./server";

/** Server settings (docs/TEST-PLAN.md S30-01). */

describe("S30-01 server settings", () => {
  it("default to no proxy and migrations at start", () => {
    expect(loadServerSettings({})).toEqual({ trustProxy: false, migrateOnBoot: true });
  });

  it("read true and false, and list every bad value together", () => {
    expect(loadServerSettings({ TRUST_PROXY: "true", MIGRATE_ON_BOOT: "false" })).toEqual({
      trustProxy: true,
      migrateOnBoot: false,
    });
    expect(() => loadServerSettings({ TRUST_PROXY: "yes", MIGRATE_ON_BOOT: "1" })).toThrow(
      "Invalid server settings:\n  - TRUST_PROXY must be true or false.\n  - MIGRATE_ON_BOOT must be true or false.",
    );
  });
});
