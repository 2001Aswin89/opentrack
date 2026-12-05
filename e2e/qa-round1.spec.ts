import { expect, test, type Page } from "@playwright/test";

/**
 * QA round 1: fixes from the tester's audit (docs/TEST-PLAN.md S20,
 * docs/reviews/2026-10-22-qa-ux-audit.md). The tester's window was 1410 × 840.
 */

const TESTER = { width: 1410, height: 840 };
const main = (page: Page) => page.getByRole("main");
const drawer = (page: Page, key: string) =>
  page
    .getByRole("complementary", { name: `Task ${key}` })
    .or(page.getByRole("dialog", { name: `Task ${key}` }));
const listRow = (page: Page, title: string) =>
  main(page)
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: title }) });

test.use({ viewport: TESTER });

test("S20-01 a click right after closing a dialog reaches the page", async ({ page }) => {
  await page.goto("./#/settings");
  const link = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: /Asha Textiles logo/ });
  const box = await link.boundingBox();
  if (!box) throw new Error("sidebar link not laid out");
  await page.getByRole("button", { name: "Show all shortcuts" }).click();
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  await page.keyboard.press("Escape");
  // Straight away, while the dialog is still fading out.
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/#\/projects\/ATL/);
});

test("S20-02 New project with an empty name says so", async ({ page }) => {
  await page.goto("./");
  await main(page).getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByText("Enter a project name.")).toBeVisible();
  await expect(dialog.getByLabel("Project name")).toHaveAttribute("aria-invalid", "true");
});

test("S20-03 the dialog stays put when an error appears, and the key error has room", async ({
  page,
}) => {
  await page.goto("./");
  await main(page).getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Another logo");
  await dialog.getByLabel("Key").fill("ATL");
  const before = await dialog.boundingBox();
  await dialog.getByRole("button", { name: "Create project" }).click();
  const error = dialog.getByText("That key is already used by another project.");
  await expect(error).toBeVisible();
  const after = await dialog.boundingBox();
  // Within rounding: the top edge stays where it was.
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 99))).toBeLessThanOrEqual(2);
  // The error spans the form's width: one or two lines, not four.
  const lines = await error.evaluate((el) => Math.round(el.getBoundingClientRect().height / 20));
  expect(lines).toBeLessThanOrEqual(2);
});

test("S20-04 Shift+Enter in quick add creates the task and opens it", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("button", { name: "Add a task to Backlog" }).click();
  const field = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await expect(field).toBeFocused();
  await field.fill("Draft the brief");
  await field.press("Shift+Enter");
  await expect(page.getByLabel("Task title")).toHaveValue("Draft the brief");
  await expect(page).toHaveURL(/task=MBW-\d+/);
});

test("S20-05 a deleted task comes back with Undo", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-1");
  const panel = drawer(page, "MBW-1");
  await panel.getByRole("button", { name: "Delete task…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete task" }).click();
  await expect(listRow(page, "Design the home page")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Task MBW-1 restored.").first()).toBeVisible();
  await expect(listRow(page, "Design the home page")).toContainText("1 of 3 subtasks done");
  await page.getByRole("link", { name: "Design the home page" }).click();
  await drawer(page, "MBW-1").getByRole("button", { name: "History" }).click();
  await expect(drawer(page, "MBW-1")).toContainText("Restored the task");
});

test("S20-06 the browser tab names the page", async ({ page }) => {
  await page.goto("./");
  await expect(page).toHaveTitle("Projects · Plotstead demo");
  await page.goto("./#/projects/MBW/list");
  await expect(page).toHaveTitle("Malabar Bakes website · List · Plotstead demo");
  await page.getByRole("link", { name: "Design the home page" }).click();
  await expect(page).toHaveTitle(
    "MBW-1 Design the home page · Malabar Bakes website · List · Plotstead demo",
  );
  await page.goto("./#/settings");
  await expect(page).toHaveTitle("Settings · Plotstead demo");
});

test("S20-07 a filter names what it is set to", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const filters = page.getByRole("search", { name: "Filter tasks" });
  await filters.getByRole("button", { name: "Priority", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "High" }).click();
  await page.keyboard.press("Escape");
  await expect(filters.getByRole("button", { name: "Priority: High" })).toBeVisible();
});

test("S20-08 the drawer's due date reads like dates elsewhere", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-5");
  await expect(
    drawer(page, "MBW-5").getByRole("button", { name: /^Due date: Overdue, due / }),
  ).toBeVisible();
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  const empty = drawer(page, "MBW-9").getByRole("button", { name: "Due date: No due date" });
  await expect(empty).toHaveText("Add a due date");
  await empty.click();
  await expect(drawer(page, "MBW-9").getByLabel("Due date", { exact: true })).toBeFocused();
});

test("S20-09 project settings say when there is nothing to save", async ({ page }) => {
  await page.goto("./#/projects/MBW/settings");
  const save = page.getByRole("button", { name: "Save changes" });
  await save.click();
  await expect(page.getByText("No changes to save.")).toBeVisible();
  await page.getByLabel("Project name").fill("Malabar Bakes site");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await save.click();
  await expect(page.getByText("Unsaved changes")).toHaveCount(0);
});

test("S20-10 the key's help text uses the project's own key", async ({ page }) => {
  await page.goto("./#/projects/MBW/settings");
  await expect(page.getByText("Task numbers such as MBW-12 use the key")).toBeVisible();
});

test("S20-11 a board card shows its whole title on hover", async ({ page }) => {
  await page.goto("./#/projects/MBW/board");
  await expect(page.locator('[data-task-link="MBW-9"]')).toHaveAttribute(
    "title",
    "Update the Google Business profile",
  );
});

test("S20-12 a board card's menu opens, copies the link and deletes", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("./#/projects/MBW/board");
  const menu = page.getByRole("button", { name: "More actions for MBW-6", exact: true });

  await menu.click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Link to MBW-6 copied.").first()).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/#\/projects\/MBW\/board\?task=MBW-6$/);

  await expect(page.getByRole("menu")).toHaveCount(0);
  await menu.click();
  await page.getByRole("menuitem", { name: "Open" }).click();
  await expect(drawer(page, "MBW-6").getByLabel("Task title")).toHaveValue(
    "Add a WhatsApp order button",
  );
  await page.keyboard.press("Escape");
  await expect(drawer(page, "MBW-6")).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);

  await menu.click();
  await page.getByRole("menuitem", { name: "Delete task…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete task" }).click();
  await expect(page.locator('[data-task-link="MBW-6"]')).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('[data-task-link="MBW-6"]')).toBeVisible();
});

test("S20-13 the signal priority icons show all their bars", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const low = listRow(page, "Onam special banner").getByRole("button", {
    name: /^Priority of MBW-8: Low/,
  });
  // Duotone draws the full signal faintly behind the filled bars.
  await expect(low.locator("svg [opacity]").first()).toBeAttached();
});

test("S20-14 board columns share the width and the scrollbar sits at the bottom", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/board");
  const board = page.getByRole("region", { name: "Board" });
  await expect(board.locator("section")).toHaveCount(4);
  const widths = await board
    .locator("section")
    .evaluateAll((columns) => columns.map((c) => Math.round(c.getBoundingClientRect().width)));
  expect(new Set(widths).size).toBe(1);
  // All four fit beside the sidebar at the tester's width: no sideways scrolling.
  const fits = await board.evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
  const bottom = await board.evaluate((el) => el.getBoundingClientRect().bottom);
  expect(bottom).toBeGreaterThan(TESTER.height - 40);
});

test("S20-15 an empty column says so right under its header", async ({ page }) => {
  await page.goto("./");
  await main(page).getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Empty board");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.goto("./#/projects/EB/board");
  const column = page.getByRole("region", { name: "Board" }).locator("section").first();
  const note = column.getByText("No tasks");
  await expect(note).toBeVisible();
  const [noteTop, listTop] = await Promise.all([
    note.evaluate((el) => el.getBoundingClientRect().top),
    column.locator("[data-task-column]").evaluate((el) => el.getBoundingClientRect().top),
  ]);
  expect(noteTop).toBeLessThan(listTop);
});
