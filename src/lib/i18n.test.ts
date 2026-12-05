import { describe, expect, it } from "vitest";

import { PALETTE } from "@/shared/palette";

import { t, type MessageKey } from "./i18n";

describe("S0-05 i18n", () => {
  it("returns catalog text", () => {
    expect(t("app.name")).toBe("OpenTrack");
  });

  it("fills parameters and leaves unknown ones as they are", () => {
    expect(t("projects.counts", { open: 3, total: 8 })).toBe("3 open, 8 total");
    expect(t("projects.counts", { open: 3 })).toBe("3 open, {total} total");
  });

  it("has a label for every palette colour", () => {
    for (const name of PALETTE) {
      expect(t(`palette.${name}` as MessageKey)).toBeTruthy();
    }
  });
});
