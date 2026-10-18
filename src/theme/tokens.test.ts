import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { PALETTE } from "@/shared/palette";

import { CONTRAST, contrastRatio } from "./contrast";
import { isColorValue, parseTokens, type TokenMap } from "./parse-tokens";

const css = readFileSync(fileURLToPath(new URL("./tokens.css", import.meta.url)), "utf8");
const { light, dark } = parseTokens(css);

/** Dark values fall back to light for theme-independent tokens. */
const darkResolved: TokenMap = new Map([...light, ...dark]);

const THEMES = [
  ["light", light],
  ["dark", darkResolved],
] as const;

const PARTS = ["fg", "bg", "dot"] as const;

function color(tokens: TokenMap, name: string): string {
  const value = tokens.get(name);
  if (!value || !isColorValue(value)) throw new Error(`${name} is not a hex colour: ${value}`);
  return value;
}

function expectContrast(tokens: TokenMap, fg: string, bg: string, minimum: number) {
  const ratio = contrastRatio(color(tokens, fg), color(tokens, bg));
  expect(ratio, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimum);
}

describe("S0-01 design tokens: structure", () => {
  it("defines every palette colour, in both themes", () => {
    for (const name of PALETTE) {
      for (const part of PARTS) {
        expect(light.has(`--cat-${name}-${part}`), `light --cat-${name}-${part}`).toBe(true);
        expect(dark.has(`--cat-${name}-${part}`), `dark --cat-${name}-${part}`).toBe(true);
      }
    }
  });

  it("has no category tokens that palette.ts does not know about", () => {
    const names = new Set<string>(PALETTE);
    for (const key of [...light.keys(), ...dark.keys()]) {
      const match = /^--cat-([a-z]+)-/.exec(key);
      if (match?.[1]) expect(names.has(match[1]), `${key} is not in palette.ts`).toBe(true);
    }
  });

  it("gives every light colour a dark value and vice versa", () => {
    const lightColors = [...light].filter(([, v]) => isColorValue(v)).map(([k]) => k);
    const darkColors = [...dark].filter(([, v]) => isColorValue(v)).map(([k]) => k);
    expect(darkColors.sort()).toEqual(lightColors.sort());
  });
});

describe.each(THEMES)("S0-02 design tokens: contrast in the %s theme", (_theme, tokens) => {
  const surfaces = ["--canvas", "--surface", "--surface-muted", "--surface-raised"];

  it("keeps every text colour readable on every surface", () => {
    for (const fg of ["--text", "--text-secondary", "--text-muted"]) {
      for (const bg of surfaces) expectContrast(tokens, fg, bg, CONTRAST.text);
    }
  });

  it("keeps accent, semantic and button colours readable", () => {
    for (const bg of ["--canvas", "--surface", "--surface-raised"]) {
      expectContrast(tokens, "--accent", bg, CONTRAST.text);
      for (const fg of ["--danger", "--warning", "--success"]) {
        expectContrast(tokens, fg, bg, CONTRAST.text);
      }
    }
    expectContrast(tokens, "--accent-strong", "--accent-subtle", CONTRAST.text);
    expectContrast(tokens, "--ink-fg", "--ink", CONTRAST.text);
    expectContrast(tokens, "--accent-fill-fg", "--accent-fill", CONTRAST.text);
    expectContrast(tokens, "--danger-fill-fg", "--danger-fill", CONTRAST.text);
    expectContrast(tokens, "--ink-fg", "--ink-hover", CONTRAST.text);
    expectContrast(tokens, "--accent-fill-fg", "--accent-fill-hover", CONTRAST.text);
    expectContrast(tokens, "--danger-fill-fg", "--danger-fill-hover", CONTRAST.text);
  });

  it("keeps input outlines and the focus ring visible", () => {
    for (const bg of surfaces) {
      expectContrast(tokens, "--border-strong", bg, CONTRAST.graphics);
      expectContrast(tokens, "--accent", bg, CONTRAST.graphics);
    }
  });

  it("keeps label chips readable and colour dots visible", () => {
    for (const name of PALETTE) {
      expectContrast(tokens, `--cat-${name}-fg`, `--cat-${name}-bg`, CONTRAST.text);
      for (const bg of ["--surface", "--surface-raised"]) {
        expectContrast(tokens, `--cat-${name}-dot`, bg, CONTRAST.graphics);
      }
    }
  });
});
