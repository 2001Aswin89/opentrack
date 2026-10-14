import { describe, expect, it } from "vitest";

import { isPaletteColor, nextProjectColor, paletteVar, PALETTE, toPaletteColor } from "./palette";

describe("palette", () => {
  it("recognises palette names and rejects anything else", () => {
    expect(isPaletteColor("teal")).toBe(true);
    expect(isPaletteColor("#2563eb")).toBe(false);
    expect(isPaletteColor(undefined)).toBe(false);
  });

  it("falls back to gray for unknown names", () => {
    expect(toPaletteColor("chartreuse")).toBe("gray");
    expect(toPaletteColor("pink")).toBe("pink");
  });

  it("builds token references", () => {
    expect(paletteVar("blue", "dot")).toBe("var(--cat-blue-dot)");
  });

  it("gives new projects the next unused colour, starting at blue", () => {
    expect(nextProjectColor([])).toBe("blue");
    expect(nextProjectColor(["blue"])).toBe("purple");
    expect(nextProjectColor(["blue", "purple", "pink"])).toBe("gray");
  });

  it("keeps rotating once every colour is used", () => {
    const all = [...PALETTE];
    expect(PALETTE).toContain(nextProjectColor(all));
    expect(nextProjectColor(all)).toBe("blue");
  });
});
