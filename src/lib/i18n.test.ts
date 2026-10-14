import { describe, expect, it } from "vitest";

import { PALETTE } from "@/shared/palette";

import { t, type MessageKey } from "./i18n";

describe("i18n", () => {
  it("returns catalog text", () => {
    expect(t("app.name")).toBe("OpenTrack");
  });

  it("has a label for every palette colour", () => {
    for (const name of PALETTE) {
      expect(t(`palette.${name}` as MessageKey)).toBeTruthy();
    }
  });
});
