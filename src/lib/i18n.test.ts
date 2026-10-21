import { describe, expect, it } from "vitest";

import { PALETTE } from "@/shared/palette";

import en from "@/messages/en.json";

import { t, tp, type MessageKey } from "./i18n";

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

describe("S7-14 plurals", () => {
  it("chooses the singular or plural form by count", () => {
    expect(tp("task.moreLabelsName", 1)).toBe("1 more label");
    expect(tp("task.moreLabelsName", 2)).toBe("2 more labels");
    expect(tp("templates.taskCount", 0)).toBe("0 starter tasks");
    expect(tp("task.subtasks", 1, { done: 0, total: 1 })).toBe("0 of 1 subtask done");
  });

  it("has both forms for every plural message", () => {
    const keys = Object.keys(en);
    for (const key of keys.filter((k) => k.endsWith(".one"))) {
      expect(keys).toContain(key.replace(/\.one$/, ".other"));
    }
  });
});
