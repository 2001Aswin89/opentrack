import { describe, expect, it } from "vitest";

import { loadMaintenanceSettings } from "./maintenance";

/** Maintenance settings (docs/TEST-PLAN.md S27-01). */

describe("S27-01 maintenance settings", () => {
  it("defaults to on, every 15 minutes, 30 days for deleted tasks and keeping all activity", () => {
    expect(loadMaintenanceSettings({})).toMatchObject({
      enabled: true,
      intervalMinutes: 15,
      softDeleteRetentionDays: 30,
      activityRetentionDays: 0,
    });
  });

  it("reads the environment, treating empty variables as not set", () => {
    expect(
      loadMaintenanceSettings({
        MAINTENANCE_ENABLED: "false",
        MAINTENANCE_INTERVAL_MIN: "60",
        SOFT_DELETE_RETENTION_DAYS: "7",
        ACTIVITY_RETENTION_DAYS: "365",
      }),
    ).toMatchObject({
      enabled: false,
      intervalMinutes: 60,
      softDeleteRetentionDays: 7,
      activityRetentionDays: 365,
    });
    expect(
      loadMaintenanceSettings({ MAINTENANCE_ENABLED: "", MAINTENANCE_INTERVAL_MIN: "" }),
    ).toMatchObject({ enabled: true, intervalMinutes: 15 });
  });

  it("reports every bad value together", () => {
    expect(() =>
      loadMaintenanceSettings({
        MAINTENANCE_ENABLED: "yes",
        MAINTENANCE_INTERVAL_MIN: "0",
        SOFT_DELETE_RETENTION_DAYS: "0",
        ACTIVITY_RETENTION_DAYS: "-1",
      }),
    ).toThrow(
      /MAINTENANCE_ENABLED must be true or false\.[\s\S]*MAINTENANCE_INTERVAL_MIN must be a whole number from 1 to 1440\.[\s\S]*SOFT_DELETE_RETENTION_DAYS must be a whole number from 1 to 3650\.[\s\S]*ACTIVITY_RETENTION_DAYS must be a whole number from 0 to 36500\./,
    );
    expect(() => loadMaintenanceSettings({ MAINTENANCE_INTERVAL_MIN: "1.5" })).toThrow(
      /MAINTENANCE_INTERVAL_MIN/,
    );
  });
});
