import { gzipSync } from "node:zlib";

import { expect, test, type Page } from "@playwright/test";

/**
 * Performance at 5,000 tasks (docs/PERFORMANCE.md; TEST-PLAN S15-01, S15-02). Timing depends on
 * the machine, so these run only when asked: `npm run test:perf` (the "performance" project in
 * playwright.config.ts). Chromium, with the CPU slowed 4x.
 */

// Slowed down 4x, loading 1,000 rows takes a while; the budgets below are what is checked.
test.setTimeout(180_000);

/** Budgets on the slowed profile, with the reasons for each in docs/PERFORMANCE.md. */
const BUDGET = {
  listReadyMs: 2500,
  boardReadyMs: 1500,
  drawerReadyMs: 1000,
  /** No main-thread task longer than this while scrolling. */
  scrollTaskMs: 200,
  /** Each key press in the search box is answered (painted) within this. */
  keyPressMs: 200,
  /** The one task that replaces 1,000 loaded rows with the search results. */
  searchSwapMs: 500,
  /** The demo carries its data store and sample data; the real app's budget is set in M2. */
  demoScriptKbGzip: 330,
};
const CPU_SLOWDOWN = 4;

async function slowCpu(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
}

type Timings = { longTasks: number[]; keyPresses: number[] };

/**
 * Records long main-thread tasks and key press latency (Event Timing, as in INP) from now on;
 * returns a reader that also starts a fresh record.
 */
async function watchMainThread(page: Page) {
  await page.evaluate(() => {
    const store = window as unknown as { timings: Timings };
    store.timings = { longTasks: [], keyPresses: [] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) store.timings.longTasks.push(entry.duration);
    }).observe({ type: "longtask" });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as PerformanceEventTiming[]) {
        if (entry.name === "keydown") store.timings.keyPresses.push(entry.duration);
      }
    }).observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
  });
  return () =>
    page.evaluate(() => {
      const store = window as unknown as { timings: Timings };
      const taken = store.timings;
      store.timings = { longTasks: [], keyPresses: [] };
      return taken;
    });
}

const longest = (values: number[]) => Math.max(0, ...values);
const top = (values: number[]) =>
  [...values]
    .sort((a, b) => b - a)
    .slice(0, 5)
    .map(Math.round)
    .join(", ");

const report = (name: string, value: number, unit = "ms") =>
  test.info().annotations.push({ type: name, description: `${Math.round(value)} ${unit}` });

/**
 * Timed steps wait inside the page with plain selectors. Playwright's expect() builds
 * accessibility snapshots while it waits, and role queries compute accessible names, both on the
 * page's main thread (seen in a profile with Playwright 1.64). With hundreds of rows in a slowed
 * page that takes seconds, which would be measured as the app's own work.
 */
/** Resolves when the page's main thread is next idle. */
const settle = (page: Page) =>
  page.evaluate(() => new Promise<void>((resolve) => requestIdleCallback(() => resolve())));
const TASK_LINK = (key: string) => `[data-task-link="${key}"]`;
const taskLink = (page: Page, key: string) => page.locator(TASK_LINK(key));
const waitFor = (page: Page, check: () => boolean, timeout = 20_000) =>
  page.waitForFunction(check, undefined, { timeout });
const waitForTask = (page: Page, key: string, timeout?: number) =>
  page.waitForFunction((selector) => document.querySelector(selector) !== null, TASK_LINK(key), {
    timeout: timeout ?? 20_000,
  });

test("S15-01 list, board and drawer open within budget with 5,000 tasks", async ({ page }) => {
  await slowCpu(page);

  const startList = Date.now();
  await page.goto("./?seed=large#/projects/BULK/list");
  await waitForTask(page, "BULK-1");
  const list = Date.now() - startList;
  report("list ready", list);

  // The rest of the list finishes first, so the drawer is timed on its own.
  await settle(page);
  const startDrawer = Date.now();
  await taskLink(page, "BULK-1").click();
  await waitFor(
    page,
    () =>
      document.querySelector<HTMLTextAreaElement>('textarea[id$="-title"]')?.value ===
      "Sample task 1",
  );
  const drawer = Date.now() - startDrawer;
  report("drawer ready", drawer);

  const startBoard = Date.now();
  await page.goto("./?seed=large#/projects/BULK/board");
  await waitForTask(page, "BULK-1");
  const board = Date.now() - startBoard;
  report("board ready", board);

  expect(list, "list").toBeLessThan(BUDGET.listReadyMs);
  expect(drawer, "drawer").toBeLessThan(BUDGET.drawerReadyMs);
  expect(board, "board").toBeLessThan(BUDGET.boardReadyMs);
});

test("S15-02 scrolling through 1,000 rows and searching keep the main thread free", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./?seed=large#/projects/BULK/list?group=none");
  await waitForTask(page, "BULK-1");
  await slowCpu(page);
  const taken = await watchMainThread(page);

  // Scroll until 1,000 rows are loaded (pages load as the end comes into view).
  const rows = page.locator('main [role="row"]:has([role="cell"])');
  for (let i = 0; i < 400 && (await rows.count()) < 1000; i++) {
    await page.mouse.wheel(0, 2400);
    await page.waitForTimeout(50);
  }
  expect(await rows.count()).toBeGreaterThanOrEqual(1000);
  const scrolling = await taken();
  report("scroll: long tasks", scrolling.longTasks.length, "tasks");
  report("scroll: longest tasks", 0, `ms: ${top(scrolling.longTasks)}`);

  const search = page.locator("input[type=search]");
  await search.click();
  await page.keyboard.type("Sample task 4999", { delay: 60 });
  const typing = await taken();
  report("typing: slowest key presses", 0, `ms: ${top(typing.keyPresses)}`);
  await waitForTask(page, "BULK-4999", 10_000);
  const swap = await taken();
  report(
    "search results: longest tasks",
    0,
    `ms: ${top([...typing.longTasks, ...swap.longTasks])}`,
  );

  expect(longest(scrolling.longTasks), "scrolling").toBeLessThan(BUDGET.scrollTaskMs);
  expect(longest(typing.keyPresses), "key presses").toBeLessThan(BUDGET.keyPressMs);
  expect(longest([...typing.longTasks, ...swap.longTasks]), "search results").toBeLessThan(
    BUDGET.searchSwapMs,
  );
});

test("S15-01 the demo page's JavaScript stays within budget", async ({ page }) => {
  const scripts = new Map<string, Buffer>();
  page.on("response", async (response) => {
    if (response.request().resourceType() === "script") {
      scripts.set(response.url(), await response.body());
    }
  });
  await page.goto("./#/projects/MBW/list");
  await expect(page.getByRole("link", { name: "Design the home page" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const sizes = [...scripts].map(([url, body]) => [url, gzipSync(body).length / 1024] as const);
  for (const [url, size] of sizes.sort((a, b) => b[1] - a[1])) {
    report(url.split("/").pop() ?? url, size, "KB gzip");
  }
  const kb = sizes.reduce((sum, [, size]) => sum + size, 0);
  report("demo scripts", kb, "KB gzip");
  expect(kb).toBeLessThan(BUDGET.demoScriptKbGzip);
});
