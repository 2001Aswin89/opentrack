import { describe, expect, it } from "vitest";

import { isProjectKey, normalizeProjectKey, suggestProjectKey } from "./project-key";

describe("project keys", () => {
  it("validates the key format", () => {
    expect(isProjectKey("WEB")).toBe(true);
    expect(isProjectKey("A1")).toBe(true);
    expect(isProjectKey("web")).toBe(false);
    expect(isProjectKey("1AB")).toBe(false);
    expect(isProjectKey("A")).toBe(false);
    expect(isProjectKey("ABCDEFGHIJK")).toBe(false);
  });

  it("normalises typed keys", () => {
    expect(normalizeProjectKey("we-b 2")).toBe("WEB2");
  });

  it("suggests initials for multi-word names", () => {
    expect(suggestProjectKey("Malabar Bakes website")).toBe("MBW");
  });

  it("suggests the first letters for single words", () => {
    expect(suggestProjectKey("Invoices")).toBe("INV");
  });

  it("avoids keys already taken", () => {
    expect(suggestProjectKey("Invoices", ["INV"])).toBe("INV2");
    expect(suggestProjectKey("Invoices", ["inv", "INV2"])).toBe("INV3");
  });

  it("falls back for names without Latin letters", () => {
    expect(suggestProjectKey("വെബ്സൈറ്റ്")).toBe("PRJ");
    expect(suggestProjectKey("2026")).toBe("PRJ");
  });

  it("always produces a valid key", () => {
    for (const name of ["Q3 GST filing", "a", "Logo options for Asha Textiles", "   "]) {
      expect(isProjectKey(suggestProjectKey(name))).toBe(true);
    }
  });
});
