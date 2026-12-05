/**
 * Makes the brand files (DESIGN.md 13) from the design tokens, the mark's geometry
 * (src/components/brand/mark.json), the catalog and the board screenshot:
 *
 * - src/app/icon.svg: the favicon, following the browser's light or dark setting;
 * - src/app/icon1.png (32 px) and src/app/apple-icon.png (180 px): the mark on its tile;
 * - public/og-image.png (1200 x 630): the share image;
 * - src/theme/brand-manifest.json: a fingerprint of the inputs, checked by brand-assets.test.ts.
 *
 * Run it after changing any of those inputs (and after `npm run screenshots`).
 * Usage: npm run brand
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { chromium, type Page } from "@playwright/test";

import {
  SHARE_SCREENSHOT,
  brandFingerprint,
  collectBrandInputs,
  faviconSvg,
  tileSvg,
  type BrandInputs,
} from "../src/theme/brand-assets.ts";
import { parseTokens } from "../src/theme/parse-tokens.ts";

const ROOT = process.cwd();
const FONTS = "node_modules/geist/dist/fonts/geist-sans";
/** Corner radius of the 32 px tile, in percent of its size; the Apple icon is square (iOS rounds it). */
const SMALL_TILE_RADIUS = 22;

const dataUrl = (path: string, type: string) =>
  `data:${type};base64,${readFileSync(join(ROOT, path)).toString("base64")}`;

async function renderPng(page: Page, html: string, width: number, height: number, file: string) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<body style="margin:0">${html}</body>`);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(ROOT, file), await page.screenshot({ omitBackground: true }));
  console.log(`Saved ${file}`);
}

function sizedSvg(svg: string, size: number) {
  return svg.replace("<svg ", `<svg width="${size}" height="${size}" `);
}

/** The share image: mark and name, the headline and its sentence, and the real board. */
function shareImage({ colors, mark, copy }: BrandInputs) {
  const theme = colors.light;
  const markSvg = `<svg viewBox="${mark.viewBox}" width="52" height="52"><path d="${mark.ring.d}" fill="none" stroke="${theme.ring}" stroke-width="${mark.ring.strokeWidth}" stroke-linecap="round"/><circle cx="${mark.dot.cx}" cy="${mark.dot.cy}" r="${mark.dot.r}" fill="${theme.dot}"/></svg>`;
  return `
    <style>
      @font-face { font-family: Geist; font-weight: 400; src: url(${dataUrl(`${FONTS}/Geist-Regular.woff2`, "font/woff2")}); }
      @font-face { font-family: Geist; font-weight: 600; src: url(${dataUrl(`${FONTS}/Geist-SemiBold.woff2`, "font/woff2")}); }
      .page { position: relative; width: 1200px; height: 630px; overflow: hidden; background: ${theme.canvas}; font-family: Geist; color: ${theme.text}; }
      .brand { position: absolute; left: 72px; top: 64px; display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 600; letter-spacing: -0.02em; }
      .headline { position: absolute; left: 72px; top: 170px; width: 560px; margin: 0; font-size: 60px; line-height: 1.06; font-weight: 600; letter-spacing: -0.03em; }
      .body { position: absolute; left: 72px; top: 330px; width: 500px; margin: 0; font-size: 26px; line-height: 1.4; color: ${theme.muted}; }
      .shot { position: absolute; left: 680px; top: 96px; width: 900px; border: 2px solid ${theme.border}; border-radius: 16px; }
    </style>
    <div class="page">
      <div class="brand">${markSvg}<span>${copy.name}</span></div>
      <h1 class="headline">${copy.headline}</h1>
      <p class="body">${copy.body}</p>
      <img class="shot" src="${dataUrl(SHARE_SCREENSHOT, "image/webp")}" alt="">
    </div>`;
}

const inputs = collectBrandInputs(ROOT, parseTokens);
writeFileSync(join(ROOT, "src/app/icon.svg"), faviconSvg(inputs.mark, inputs.colors));
console.log("Saved src/app/icon.svg");

const browser = await chromium.launch();
const page = await browser.newPage();
const tile = (radius: number) => tileSvg(inputs.mark, inputs.colors, radius);
await renderPng(page, sizedSvg(tile(SMALL_TILE_RADIUS), 32), 32, 32, "src/app/icon1.png");
await renderPng(page, sizedSvg(tile(0), 180), 180, 180, "src/app/apple-icon.png");
await renderPng(page, shareImage(inputs), 1200, 630, "public/og-image.png");
await browser.close();

writeFileSync(
  join(ROOT, "src/theme/brand-manifest.json"),
  `${JSON.stringify({ fingerprint: brandFingerprint(inputs) }, null, 2)}\n`,
);
console.log("Saved src/theme/brand-manifest.json");
