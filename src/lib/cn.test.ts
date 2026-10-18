import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { cn, TOKEN_SCALES } from "./cn";

const globals = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
const themeBlock = /@theme inline\s*{([\s\S]*?)}/.exec(globals)?.[1] ?? "";

function namesFor(prefix: string): string[] {
  const pattern = new RegExp(`--${prefix}-([\\w-]+?)\\s*:`, "g");
  return [...themeBlock.matchAll(pattern)]
    .map((match) => match[1] ?? "")
    .filter((name) => !name.includes("--"));
}

describe("S0-04 cn token scales", () => {
  it.each([
    ["color", TOKEN_SCALES.color],
    ["text", TOKEN_SCALES.text],
    ["radius", TOKEN_SCALES.radius],
    ["shadow", TOKEN_SCALES.shadow],
    ["ease", TOKEN_SCALES.ease],
  ])("matches the %s tokens in globals.css", (prefix, names) => {
    const fromCss = namesFor(prefix).filter((name) => !name.endsWith("-line-height"));
    expect([...names].sort()).toEqual([...new Set(fromCss)].sort());
  });
});

describe("cn", () => {
  it("keeps a text colour and a text size together", () => {
    expect(cn("text-sm text-fg-muted")).toBe("text-sm text-fg-muted");
  });

  it("lets later classes win within the same group", () => {
    expect(cn("text-fg", "text-fg-muted")).toBe("text-fg-muted");
    expect(cn("bg-surface px-2", "bg-ink")).toBe("px-2 bg-ink");
    expect(cn("rounded-control", "rounded-card")).toBe("rounded-card");
  });

  it("treats colour keywords as colours, so a token colour can replace them", () => {
    expect(cn("border-b-2 border-transparent", "border-accent")).toBe("border-b-2 border-accent");
    expect(cn("text-current", "text-fg")).toBe("text-fg");
  });

  it("drops falsy values", () => {
    expect(cn("px-2", false, undefined, "py-1")).toBe("px-2 py-1");
  });
});
