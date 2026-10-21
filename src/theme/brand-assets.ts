import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ThemeTokens, TokenMap } from "./parse-tokens";

/**
 * The brand files (DESIGN.md 13) are made from the design tokens and the mark's geometry by
 * scripts/build-brand.mts. These helpers are shared by that script and its drift test (S8-11), so
 * a token change that is not followed by `npm run brand` fails the tests.
 *
 * No imports apart from Node built-ins and types: the script runs them with Node's type stripping.
 */

export type MarkGeometry = {
  viewBox: string;
  ring: { d: string; strokeWidth: number };
  dot: { cx: number; cy: number; r: number };
};

type MarkColors = { ring: string; dot: string };

type ThemeColors = MarkColors & { canvas: string; text: string; muted: string; border: string };

export type BrandColors = {
  light: ThemeColors;
  dark: ThemeColors;
  /** App icons sit on a tile, so they read on any background. */
  tile: MarkColors & { background: string };
};

function read(tokens: TokenMap, name: string): string {
  const value = tokens.get(name);
  if (!value) throw new Error(`The brand needs ${name} in src/theme/tokens.css.`);
  return value;
}

export function brandColors({ light, dark }: ThemeTokens): BrandColors {
  const darkResolved: TokenMap = new Map([...light, ...dark]);
  const theme = (tokens: TokenMap) => ({
    ring: read(tokens, "--text"),
    dot: read(tokens, "--accent"),
    canvas: read(tokens, "--canvas"),
    text: read(tokens, "--text"),
    muted: read(tokens, "--text-secondary"),
    border: read(tokens, "--border"),
  });
  return {
    light: theme(light),
    dark: theme(darkResolved),
    tile: {
      background: read(light, "--ink"),
      ring: read(light, "--ink-fg"),
      dot: read(darkResolved, "--accent"),
    },
  };
}

/** The mark's shapes; `ring` and `dot` are the attributes that colour them. */
function markShapes(mark: MarkGeometry, ring: string, dot: string): string {
  return (
    `<path d="${mark.ring.d}" fill="none" ${ring} stroke-width="${mark.ring.strokeWidth}" stroke-linecap="round"/>` +
    `<circle cx="${mark.dot.cx}" cy="${mark.dot.cy}" r="${mark.dot.r}" ${dot}/>`
  );
}

/** The favicon: the bare mark, recoloured for a dark browser theme. */
export function faviconSvg(mark: MarkGeometry, colors: BrandColors): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${mark.viewBox}">`,
    `<style>.r{stroke:${colors.light.ring}}.d{fill:${colors.light.dot}}` +
      `@media (prefers-color-scheme:dark){.r{stroke:${colors.dark.ring}}.d{fill:${colors.dark.dot}}}</style>`,
    markShapes(mark, 'class="r"', 'class="d"'),
    "</svg>",
    "",
  ].join("\n");
}

/** The mark on its tile, as used for the PNG icons (`radius` 0 for a full-bleed square). */
export function tileSvg(mark: MarkGeometry, colors: BrandColors, radius: number): string {
  const [, , width = 32] = mark.viewBox.split(" ").map(Number);
  const pad = width * 0.16;
  const size = width + pad * 2;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${size} ${size}">`,
    `<rect x="${-pad}" y="${-pad}" width="${size}" height="${size}" rx="${(radius / 100) * size}" fill="${colors.tile.background}"/>`,
    markShapes(mark, `stroke="${colors.tile.ring}"`, `fill="${colors.tile.dot}"`),
    "</svg>",
  ].join("");
}

/** Bump when the drawing code in scripts/build-brand.mts changes. */
export const BRAND_RENDER_VERSION = 1;

/** The board capture the share image shows (scripts/capture-screenshots.mts). */
export const SHARE_SCREENSHOT = "public/screenshots/board-light.webp";

export type BrandInputs = {
  colors: BrandColors;
  mark: MarkGeometry;
  copy: { name: string; headline: string; body: string };
  screenshot: string;
  version: number;
};

/**
 * Everything the brand files are made from, read from the project at `root`. `parse` is the token
 * parser (src/theme/parse-tokens.ts), passed in so this file needs no project imports.
 */
export function collectBrandInputs(root: string, parse: (css: string) => ThemeTokens): BrandInputs {
  const text = (path: string) => readFileSync(join(root, path), "utf8");
  const messages = JSON.parse(text("src/messages/en.json")) as Record<string, string>;
  const message = (key: string) => {
    const value = messages[key];
    if (!value) throw new Error(`The brand needs "${key}" in src/messages/en.json.`);
    return value;
  };
  return {
    colors: brandColors(parse(text("src/theme/tokens.css"))),
    mark: JSON.parse(text("src/components/brand/mark.json")) as MarkGeometry,
    copy: {
      name: message("app.name"),
      headline: message("landing.heroHeading"),
      body: message("landing.heroBody"),
    },
    screenshot: createHash("sha256")
      .update(readFileSync(join(root, SHARE_SCREENSHOT)))
      .digest("hex"),
    version: BRAND_RENDER_VERSION,
  };
}

/** A short hash of everything the brand files are made from. */
export function brandFingerprint(inputs: BrandInputs): string {
  return createHash("sha256").update(JSON.stringify(inputs)).digest("hex").slice(0, 16);
}

/** Width and height from a PNG header. */
export function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
