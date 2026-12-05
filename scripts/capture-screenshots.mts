/**
 * Captures the real product screenshots for the landing page (DESIGN.md 12: real screenshots
 * from the demo, never mock-ups): the board on a laptop and the list on a phone, in light and
 * dark. Run after `npm run build:demo`, then `npm run brand` (the share image uses the board).
 *
 * Usage: npm run screenshots
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

import { chromium, type BrowserContextOptions } from "@playwright/test";
import sharp from "sharp";

const DIST = process.argv[2] ?? "dist-demo";
const PORT = 4180;
const ORIGIN = `http://localhost:${PORT}`;
const OUT = "public/screenshots";
const WEBP_QUALITY = 82;

type Shot = {
  name: string;
  path: string;
  ready: string;
  context: BrowserContextOptions;
  /** Preferences set before the page loads. */
  storage?: Record<string, string>;
};

const SHOTS: Shot[] = [
  {
    name: "board",
    path: "/demo/#/projects/MBW/board",
    ready: "Design the home page",
    // Sidebar hidden and just wide enough for all four columns, so text stays legible when the
    // landing page scales the picture down.
    context: { viewport: { width: 1320, height: 600 }, deviceScaleFactor: 2 },
    storage: { "plotstead.sidebar": "closed" },
  },
  {
    // A task open on the board (S43-05); the subtask only shows once the drawer is open.
    name: "task",
    path: "/demo/#/projects/MBW/board?task=MBW-1",
    ready: "Menu grid for phones",
    context: { viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 },
    storage: { "plotstead.sidebar": "closed" },
  },
  {
    name: "phone-list",
    path: "/demo/#/projects/MBW/list",
    ready: "Design the home page",
    context: {
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    },
  },
];

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch(`${ORIGIN}/demo/`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`The demo did not start; is there a build in ${DIST}?`);
}

const server = spawn(process.execPath, ["scripts/serve-static.mjs", DIST, String(PORT)], {
  stdio: "ignore",
});
try {
  await waitForServer();
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const shot of SHOTS) {
    for (const theme of ["light", "dark"] as const) {
      const context = await browser.newContext({ ...shot.context, colorScheme: theme });
      await context.addInitScript(
        (entries) => entries.forEach(([key, value]) => localStorage.setItem(key, value)),
        Object.entries({ ...shot.storage, "plotstead.theme": theme }),
      );
      const page = await context.newPage();
      await page.goto(`${ORIGIN}${shot.path}`);
      await page.getByText(shot.ready).first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      // Let entrance animations finish.
      await page.waitForTimeout(500);
      const file = `${OUT}/${shot.name}-${theme}.webp`;
      await sharp(await page.screenshot())
        .webp({ quality: WEBP_QUALITY })
        .toFile(file);
      console.log(`Saved ${file}`);
      await context.close();
    }
  }
  await browser.close();
} finally {
  server.kill();
}
