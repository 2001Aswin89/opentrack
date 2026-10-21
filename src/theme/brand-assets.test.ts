import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { brandFingerprint, collectBrandInputs, faviconSvg, pngSize } from "./brand-assets";
import manifest from "./brand-manifest.json";
import { parseTokens } from "./parse-tokens";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const file = (path: string) => readFileSync(`${ROOT}/${path}`);
const STALE = "The brand files are out of date: run `npm run brand` and commit the result.";

describe("S8-11 brand files come from the design tokens", () => {
  const inputs = collectBrandInputs(ROOT, parseTokens);

  it("the favicon is the mark in the token colours, switching for a dark browser", () => {
    const svg = file("src/app/icon.svg").toString("utf8");
    expect(svg, STALE).toBe(faviconSvg(inputs.mark, inputs.colors));
    expect(svg).toContain(`stroke:${inputs.colors.light.ring}`);
    expect(svg).toMatch(
      /@media \(prefers-color-scheme:dark\)\{\.r\{stroke:[^}]+\}\.d\{fill:[^}]+\}\}/,
    );
  });

  it("the PNG icons and the share image were made from the current tokens, mark, copy and board", () => {
    expect(manifest.fingerprint, STALE).toBe(brandFingerprint(inputs));
  });

  it("S8-09 every PNG has the size browsers and link previews expect", () => {
    expect(pngSize(file("src/app/icon1.png"))).toEqual({ width: 32, height: 32 });
    expect(pngSize(file("src/app/apple-icon.png"))).toEqual({ width: 180, height: 180 });
    expect(pngSize(file("public/og-image.png"))).toEqual({ width: 1200, height: 630 });
  });

  it("a token change is noticed", () => {
    const changed = structuredClone(inputs);
    changed.colors.light.dot = "#000000"; // design-tokens: allow
    expect(brandFingerprint(changed)).not.toBe(brandFingerprint(inputs));
  });
});
