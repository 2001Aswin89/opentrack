import { describe, expect, it } from "vitest";

import { ImportError, upgradeExport } from "./import";

/** Bringing older exports up to date (docs/TEST-PLAN.md S29-06). */

describe("S29-06 schema versions", () => {
  it("runs each upgrade in turn, from the file's version to the current one", () => {
    const upgrades = {
      1: (document: Record<string, unknown> & { schemaVersion: number }) => ({
        ...document,
        labels: document.tags,
      }),
      2: (document: Record<string, unknown> & { schemaVersion: number }) => ({
        ...document,
        seen: [...((document.seen as number[]) ?? []), document.schemaVersion],
      }),
    };
    const upgraded = upgradeExport({ schemaVersion: 1, tags: ["a"] }, upgrades, 3);
    expect(upgraded).toMatchObject({ schemaVersion: 3, labels: ["a"], seen: [2] });
  });

  it("leaves a current export as it is, and refuses a gap in the upgrades", () => {
    expect(upgradeExport({ schemaVersion: 2, a: 1 }, {}, 2)).toEqual({ schemaVersion: 2, a: 1 });
    expect(() => upgradeExport({ schemaVersion: 1 }, {}, 2)).toThrow(ImportError);
    expect(() => upgradeExport({ schemaVersion: 1 }, {}, 2)).toThrow(
      /No upgrade from schema version 1/,
    );
  });
});
