import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { afterPickUp, bigProjectData, useDemoData } from "./fixtures";

/** M1 step 7: the essentials pass (docs/TEST-PLAN.md, S7-01 to S7-15). */

const PHONE = { width: 320, height: 640 };
const SMALL = { width: 640, height: 800 };
const TABLET = { width: 768, height: 1024 };

/** Every screen, with text that appears once its data has loaded. */
const SCREENS = [
  { name: "projects", path: "./", ready: "Malabar Bakes website" },
  // A Backlog card: phones show the first column only.
  {
    name: "project board",
    path: "./#/projects/MBW/board",
    ready: "Update the Google Business profile",
  },
  { name: "project list", path: "./#/projects/MBW/list", ready: "Design the home page" },
  { name: "task drawer", path: "./#/projects/MBW/list?task=MBW-1", ready: "Subtasks" },
  { name: "project settings", path: "./#/projects/MBW/settings", ready: "Archive project…" },
  { name: "settings", path: "./#/settings", ready: "Reset demo data…" },
  { name: "page not found", path: "./#/nowhere", ready: "Go to projects" },
  { name: "project not found", path: "./#/projects/NOPE/list", ready: "Project not found" },
  // Text from the gallery itself: it loads when opened, after the top bar shows its name.
  { name: "component gallery", path: "./#/dev/ui", ready: "Every component in every state." },
];

async function open(page: Page, screen: (typeof SCREENS)[number]) {
  await page.goto(screen.path);
  await expect(page.getByText(screen.ready).filter({ visible: true }).first()).toBeVisible();
}

const sidewaysOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Presses Tab (or Shift+Tab) until `target` has focus; fails if it is not in the tab order. */
async function tabTo(page: Page, target: Locator, { back = false, max = 80 } = {}) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press(back ? "Shift+Tab" : "Tab");
  }
  throw new Error(`Not reached with the keyboard: ${target}`);
}

for (const screen of SCREENS) {
  test(`S7-01 ${screen.name}: one h1, ordered headings and the page landmarks`, async ({
    page,
  }) => {
    await open(page, screen);
    // A modal drawer hides the page behind it, so headings are read from the whole document.
    const headings = await page.evaluate(() =>
      [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")]
        .filter((el) => el.getClientRects().length > 0 || el.closest(".sr-only"))
        .map((el) => ({ level: Number(el.tagName[1]), inMain: el.closest("main") !== null })),
    );
    expect(headings.filter((h) => h.level === 1)).toEqual([{ level: 1, inMain: true }]);
    // Levels never skip on the way down (an h2 is never followed by an h4).
    for (const [i, heading] of headings.entries()) {
      expect(heading.level).toBeLessThanOrEqual((headings[i - 1]?.level ?? 1) + 1);
    }
    // The main content starts with its h1.
    expect(headings.find((h) => h.inMain)?.level).toBe(1);

    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeAttached();
    await expect(page.locator("main")).toHaveCount(1);

    const results = await new AxeBuilder({ page })
      .withRules([
        "page-has-heading-one",
        "heading-order",
        "empty-heading",
        "landmark-one-main",
        "landmark-unique",
        "landmark-no-duplicate-banner",
        "landmark-no-duplicate-main",
        "landmark-banner-is-top-level",
        "landmark-main-is-top-level",
      ])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("S7-01 phones keep one h1 and the banner and main landmarks", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const screen of SCREENS.slice(0, 3)) {
    await open(page, screen);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
  }
});

for (const size of [PHONE, SMALL]) {
  test(`S7-03 every screen fits ${size.width} px with no sideways scrolling`, async ({ page }) => {
    await page.setViewportSize(size);
    for (const screen of SCREENS) {
      await open(page, screen);
      expect(await sidewaysOverflow(page), screen.name).toBeLessThanOrEqual(0);
      await expect(page.locator("h1").first()).toBeInViewport();
    }
  });
}

test("S7-03 every screen works with text at 200%", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.style.fontSize = "200%";
    });
  });
  for (const screen of SCREENS) {
    await open(page, screen);
    expect(await sidewaysOverflow(page), screen.name).toBeLessThanOrEqual(0);
    // Text grows with the setting (sizes are in rem), and nothing is clipped sideways.
    const h1 = page.locator("main h1").first();
    expect(Number.parseFloat(await h1.evaluate((el) => getComputedStyle(el).fontSize))).toBe(40);
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll("main button, main a, main label")]
        .filter((el) => el.getClientRects().length > 0 && !el.closest(".sr-only"))
        .filter((el) => {
          const style = getComputedStyle(el);
          return (
            el.scrollWidth > el.clientWidth + 1 &&
            style.overflowX !== "visible" &&
            style.textOverflow !== "ellipsis"
          );
        })
        .map((el) => el.textContent?.trim()),
    );
    expect(clipped, screen.name).toEqual([]);
  }
});

test("S7-03 the page never stops people from zooming", async ({ page }) => {
  await page.goto("./");
  const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
  expect(viewport).toContain("width=device-width");
  expect(viewport).not.toMatch(/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/);
});

test("S7-04 tablet: the menu overlays, board columns scroll inside the board, the drawer overlays", async ({
  page,
}) => {
  await page.setViewportSize(TABLET);
  await page.goto("./#/projects/MBW/board");
  await expect(page.getByText("Design the home page")).toBeVisible();

  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Main" });
  await expect(menu.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();

  const board = page.getByRole("region", { name: "Board" });
  expect(
    await board.evaluate((el) => el.scrollWidth > el.clientWidth),
    "columns wider than the screen",
  ).toBe(true);
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);

  await page.getByRole("link", { name: /^MBW-1,/ }).click();
  await expect(page.getByRole("dialog", { name: "Task MBW-1" })).toBeVisible();
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
});

const FAILING = [
  { name: "projects", path: "./?failRate=1#/" },
  { name: "project board", path: "./?failRate=1#/projects/MBW/board" },
  { name: "project list", path: "./?failRate=1#/projects/MBW/list" },
  { name: "task drawer", path: "./?failRate=1#/projects/MBW/list?task=MBW-1" },
  { name: "project settings", path: "./?failRate=1#/projects/MBW/settings" },
];

for (const screen of FAILING) {
  test(`S7-05 ${screen.name} shows an error with Try again when loading fails`, async ({
    page,
  }) => {
    await page.goto(screen.path);
    const main = page.getByRole("main");
    // Failed loads are retried twice before the error shows.
    const alert = main.getByRole("alert").filter({ hasText: "Something went wrong" });
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    const retry = alert.getByRole("button", { name: "Try again" });
    await retry.click();
    // Trying again loads again: the shimmer returns, then the same error.
    await expect(alert.or(main.getByRole("status"))).toBeVisible();
    await expect(alert).toBeVisible({ timeout: 15_000 });
  });
}

test("S7-05 the sidebar shows an error with Try again when loading fails", async ({ page }) => {
  await page.goto("./?failRate=1#/settings");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("alert")).toBeVisible({ timeout: 15_000 });
  await expect(nav.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
});

test("S7-06 the demo has a content security policy that blocks injected scripts", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const violations: string[] = [];
    (window as unknown as { cspViolations: string[] }).cspViolations = violations;
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(`${event.violatedDirective} ${event.blockedURI}`),
    );
  });
  await page.goto("./#/projects/MBW/board?task=MBW-1");
  await expect(page.getByLabel("Task title")).toHaveValue("Design the home page");

  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(policy).toMatch(/script-src 'self'( 'sha256-[A-Za-z0-9+/=]+')+;/);
  expect(policy).toContain("object-src 'none'");

  // Using the app (theme bootstrap, framework scripts, navigation) breaks no rule.
  await page.getByRole("button", { name: "Close task" }).click();
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page.getByText("Design the home page")).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations),
  ).toEqual([]);

  // A script injected into the page does not run.
  const ran = await page.evaluate(async () => {
    const script = document.createElement("script");
    script.textContent = "window.injectedScriptRan = true;";
    document.body.append(script);
    await new Promise((resolve) => setTimeout(resolve, 50));
    return (window as unknown as { injectedScriptRan?: boolean }).injectedScriptRan ?? false;
  });
  expect(ran).toBe(false);
  expect(
    await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations),
  ).toEqual(["script-src-elem inline"]);
});

test("S7-07 keyboard only: the golden path with shortcuts turned off", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./#/settings");
  const shortcuts = page.getByLabel("Use single-key shortcuts");
  await tabTo(page, shortcuts);
  await page.keyboard.press("Space");
  await expect(shortcuts).not.toBeChecked();

  // Back to the projects through the sidebar.
  const nav = page.getByRole("navigation", { name: "Main" });
  await tabTo(page, nav.getByRole("link", { name: "All projects" }), { back: true });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();

  // Create a project.
  await tabTo(page, page.getByRole("main").getByRole("button", { name: "New project" }).first());
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog.getByLabel("Project name")).toBeFocused();
  await page.keyboard.type("Keyboard run");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Keyboard run" })).toBeVisible();

  // Shortcuts are off: c types nothing and opens nothing.
  await page.keyboard.press("c");
  await expect(page.getByRole("textbox", { name: /^Add a task to/ })).toHaveCount(0);

  // Add a task with the top bar's New task button (the empty board offers one too, S46-01).
  await tabTo(page, page.getByRole("banner").getByRole("button", { name: "New task" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" })).toBeFocused();
  await page.keyboard.type("Write the brief");
  await page.keyboard.press("Enter");
  const card = page.getByRole("link", { name: /^KR-1, Write the brief/ });
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");

  // Move it to To do with the keyboard.
  await tabTo(page, card);
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Picked up KR-1 in Backlog/)).toBeAttached();
  await afterPickUp(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^KR-1 is over To do/)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Moved KR-1 to To do/)).toBeAttached();

  // Open it, set the priority, close it; focus returns to the card.
  await tabTo(page, card);
  await page.keyboard.press("Enter");
  const drawer = page.getByRole("complementary", { name: "Task KR-1" });
  await expect(drawer.getByLabel("Task title")).toHaveValue("Write the brief");
  await tabTo(page, drawer.getByRole("button", { name: /^Priority/ }));
  await page.keyboard.press("Enter");
  // Opened from the keyboard, the menu starts on its first item (Urgent).
  const option = (name: string) => page.getByRole("menuitemradio", { name });
  await expect(option("Urgent")).toBeFocused();
  await page.keyboard.press("End");
  await expect(option("No priority")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(option("Urgent")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(option("High")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(drawer.getByRole("button", { name: /^Priority/ })).toContainText("High");
  await tabTo(page, drawer.getByRole("button", { name: "Close task" }), { back: true });
  await page.keyboard.press("Enter");
  await expect(drawer).toBeHidden();
  await expect(card).toBeFocused();

  // Switch to the list and find the task there.
  await tabTo(page, page.getByRole("link", { name: "List", exact: true }), { back: true });
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("table").getByRole("link", { name: "Write the brief" }),
  ).toBeVisible();
});

/**
 * Presses `key` until the link named `last` has focus, checking after every press that the
 * focused element inside the task table passes `visible` (given its box on screen).
 */
async function walkFocus(
  page: Page,
  key: string,
  last: string,
  visible: (box: { top: number; bottom: number }) => void,
) {
  for (let i = 0; ; i++) {
    expect(i, `reached ${last}`).toBeLessThan(400);
    await page.keyboard.press(key);
    const step = await page.evaluate((name) => {
      const el = document.activeElement;
      const box = el?.closest('[role="table"]') ? el.getBoundingClientRect() : null;
      return {
        done: el?.textContent === name && el.tagName === "A",
        box: box && { top: box.top, bottom: box.bottom },
      };
    }, last);
    if (step.box) visible(step.box);
    if (step.done) return;
  }
}

test("S7-11 focus moving up the list is never hidden under the top bar", async ({ page }) => {
  test.slow();
  // One first page of rows (25), longer than the window.
  await useDemoData(page, bigProjectData(25));
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("./#/projects/BIG/list");
  await page.getByRole("link", { name: "Bulk task 025" }).focus();
  const scrolledFrom = await page.evaluate(() => window.scrollY);
  const header = (await page.getByRole("banner").boundingBox())!;
  // Shift+Tab up through every row to the first task.
  await walkFocus(page, "Shift+Tab", "Bulk task 001", (box) =>
    expect(box.top).toBeGreaterThanOrEqual(header.y + header.height),
  );
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(scrolledFrom);
});

test("S7-11 on phones, focus moving down is never hidden under the quick-add bar", async ({
  page,
}) => {
  test.slow();
  await useDemoData(page, bigProjectData(40));
  await page.setViewportSize({ width: 375, height: 667 });
  await page.goto("./#/projects/BIG/list");
  await page.getByRole("link", { name: "Bulk task 001" }).focus();
  const bar = (await page
    .getByRole("textbox", { name: "Add a task to Backlog" })
    .last()
    .boundingBox())!;
  await walkFocus(page, "Tab", "Bulk task 040", (box) =>
    expect(box.bottom).toBeLessThanOrEqual(bar.y),
  );
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

const RING_SCREENS = [
  { path: "./", ready: "Malabar Bakes website", stops: 30 },
  { path: "./#/projects/MBW/list?task=MBW-1", ready: "Subtasks", stops: 60 },
  { path: "./#/projects/MBW/board", ready: "Design the home page", stops: 40 },
  { path: "./#/settings", ready: "Reset demo data…", stops: 20 },
];

for (const screen of RING_SCREENS) {
  test(`S7-12 every control on ${screen.path} shows a focus ring from the keyboard`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(screen.path);
    await expect(page.getByText(screen.ready).first()).toBeVisible();
    const missing = new Set<string>();
    for (let i = 0; i < screen.stops; i++) {
      await page.keyboard.press("Tab");
      const ring = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) >= 2;
        const shadow = style.boxShadow !== "none";
        return {
          name: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`,
          // Chrome's date field moves focus to a calendar button inside it (not :focus-visible).
          visible:
            (el.matches(":focus-visible") || el.matches("input:focus-within")) &&
            (outline || shadow),
        };
      });
      if (ring && !ring.visible) missing.add(ring.name);
    }
    expect([...missing]).toEqual([]);
  });
}

test("S7-15 ?seed=large: 5,000 tasks in memory only; the list and board stay usable", async ({
  page,
}) => {
  const started = Date.now();
  await page.goto("./?seed=large#/projects/BULK/list");
  const backlog = page.getByRole("region", { name: /^Backlog\b/ });
  await expect(backlog.getByRole("link", { name: "Sample task 1", exact: true })).toBeVisible();
  await expect(backlog).toHaveAccessibleName(/1,?250/);
  expect(Date.now() - started).toBeLessThan(10_000);

  // Filtering and searching respond.
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("Sample task 4999");
  await expect(page.getByRole("table").getByRole("link")).toHaveText(["Sample task 4999"]);

  // The board shows every column with its count and the first cards.
  await page.goto("./?seed=large#/projects/BULK/board");
  const board = page.getByRole("region", { name: "Board" });
  for (const status of ["Backlog", "To do", "In progress", "Done"]) {
    await expect(
      board.getByRole("region", { name: new RegExp(`^${status}, 1,?250`) }),
    ).toBeVisible();
  }
  const card = page.getByRole("link", { name: /^BULK-1,/ });
  await card.focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Picked up BULK-1 in Backlog/)).toBeAttached();
  await afterPickUp(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^BULK-1 is over To do/)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Moved BULK-1 to To do/)).toBeAttached();

  // Nothing was saved.
  expect(await page.evaluate(() => localStorage.getItem("plotstead.demo.v1"))).toBeNull();
});

test("S7-16 search typed just before switching view is applied, not lost", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await search.fill("home page");
  await page.getByRole("link", { name: "Board", exact: true }).click();
  await expect(page).toHaveURL(/\/board\?.*q=home/);
  await expect(page.locator("[data-task-link]")).toHaveCount(1);

  await search.fill("");
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page).toHaveURL(/\/list$/);
  await expect(search).toHaveValue("");
  await expect(page.getByText("Update the Google Business profile")).toBeVisible();
});
