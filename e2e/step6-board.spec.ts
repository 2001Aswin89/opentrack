import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import { afterPickUp, bigProjectData, useDemoData } from "./fixtures";

/** M1 step 6: the board and drag-and-drop (docs/TEST-PLAN.md, S6-01 to S6-25). */

const board = (page: Page) => page.getByRole("region", { name: "Board" });
const column = (page: Page, status: string) =>
  board(page).getByRole("region", { name: new RegExp(`^${status}\\b`) });
const card = (page: Page, key: string) => page.getByRole("link", { name: new RegExp(`^${key},`) });
const keysIn = (col: Locator) =>
  col
    .locator("[data-task-link]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-task-link")));

type StoredTask = {
  number: number;
  statusId: string;
  completedAt: string | null;
  updatedAt: string;
};
const storedTask = (page: Page, number: number) =>
  page.evaluate((n) => {
    const data = JSON.parse(localStorage.getItem("opentrack.demo.v1") ?? "{}");
    const project = data.projects.find((p: { key: string }) => p.key === "MBW");
    return data.tasks.find(
      (t: StoredTask & { projectId: string }) => t.projectId === project.id && t.number === n,
    ) as StoredTask;
  }, number);

async function openBoard(page: Page, query = "") {
  await page.goto(`./#/projects/MBW/board${query}`);
  await expect(page.locator("[data-task-link]").first()).toBeVisible();
}

/** A mouse drag in small steps, as a person moves (the first step starts the drag). */
async function drag(
  page: Page,
  from: Locator,
  to: Locator,
  where: "top" | "center" | "bottom" = "center",
) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error("not visible");
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 3 });
  const y =
    where === "top" ? b.y + 4 : where === "bottom" ? b.y + b.height - 4 : b.y + b.height / 2;
  await page.mouse.move(b.x + b.width / 2, y, { steps: 15 });
  await page.mouse.up();
}

async function pickMove(page: Page, key: string, option: string) {
  await page.getByRole("button", { name: `More actions for ${key}`, exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: option })
    .or(page.getByRole("menuitem", { name: option }))
    .click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test("S6-01 one column per status with its name, count and cards", async ({ page }) => {
  await openBoard(page);
  await expect(board(page).getByRole("region")).toHaveCount(4);
  for (const [status, keys] of [
    ["Backlog", ["MBW-8", "MBW-9"]],
    ["To do", ["MBW-5", "MBW-6", "MBW-7"]],
    ["In progress", ["MBW-1"]],
    ["Done", ["MBW-10", "MBW-11"]],
  ] as const) {
    expect(await keysIn(column(page, status))).toEqual(keys);
    await expect(column(page, status).getByRole("heading")).toContainText(String(keys.length));
  }
});

test.describe("a column with many cards", () => {
  test.beforeEach(async ({ page }) => useDemoData(page, bigProjectData(40)));

  test("S6-02 shows the first 30 cards and loads the rest without duplicates", async ({ page }) => {
    await page.goto("./#/projects/BIG/board");
    const backlog = column(page, "Backlog");
    await expect(backlog.locator("[data-task-link]")).toHaveCount(30);
    await expect(backlog.getByRole("heading")).toContainText("40");
    await backlog.getByRole("button", { name: "Show more tasks" }).click();
    await expect(backlog.locator("[data-task-link]")).toHaveCount(40);
    expect(await keysIn(backlog)).toEqual(Array.from({ length: 40 }, (_, i) => `BIG-${i + 1}`));
  });
});

test("S6-03 drag a card within a column and to another column; the order survives a reload", async ({
  page,
}) => {
  await openBoard(page);
  await drag(page, card(page, "MBW-7"), card(page, "MBW-5"), "top");
  await expect.poll(() => keysIn(column(page, "To do"))).toEqual(["MBW-7", "MBW-5", "MBW-6"]);
  // Below the last card of another column.
  await drag(page, card(page, "MBW-9"), column(page, "In progress"), "bottom");
  await expect.poll(() => keysIn(column(page, "In progress"))).toEqual(["MBW-1", "MBW-9"]);
  await page.reload();
  await expect.poll(() => keysIn(column(page, "To do"))).toEqual(["MBW-7", "MBW-5", "MBW-6"]);
  expect(await keysIn(column(page, "In progress"))).toEqual(["MBW-1", "MBW-9"]);
});

test("S6-05 S6-24 move with the keyboard only; moves are announced; Escape cancels", async ({
  page,
}) => {
  await openBoard(page);
  await card(page, "MBW-9").focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Picked up MBW-9 in Backlog, position 2 of 2\.$/)).toBeAttached();
  await afterPickUp(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^MBW-9 is over To do/)).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Moved MBW-9 to To do/)).toBeAttached();
  await expect.poll(() => keysIn(column(page, "To do"))).toContain("MBW-9");

  await card(page, "MBW-8").focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Picked up MBW-8/)).toBeAttached();
  await afterPickUp(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^MBW-8 is over To do/)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/^Move cancelled\. MBW-8 is back where it was\.$/)).toBeAttached();
  expect(await keysIn(column(page, "Backlog"))).toEqual(["MBW-8"]);
});

test("S6-06 the Move menu moves a card to another status", async ({ page }) => {
  await openBoard(page);
  await pickMove(page, "MBW-6", "Done");
  await expect.poll(() => keysIn(column(page, "Done"))).toEqual(["MBW-10", "MBW-11", "MBW-6"]);
});

test("S6-17 Move up and Move down reorder within a column", async ({ page }) => {
  await openBoard(page);
  await pickMove(page, "MBW-7", "Move up");
  await expect.poll(() => keysIn(column(page, "To do"))).toEqual(["MBW-5", "MBW-7", "MBW-6"]);
  await pickMove(page, "MBW-5", "Move down");
  await expect.poll(() => keysIn(column(page, "To do"))).toEqual(["MBW-7", "MBW-5", "MBW-6"]);
  await page.getByRole("button", { name: "More actions for MBW-7", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Move up" })).toBeDisabled();
});

test("S6-10 with filters on, order within a column stays; moving between columns works", async ({
  page,
}) => {
  await openBoard(page, "?priority=4,2");
  await expect(page.getByText(/Filters are on/)).toBeVisible();
  await expect(page.getByRole("button", { name: "More actions for MBW-6" })).toBeVisible();
  await drag(page, card(page, "MBW-6"), card(page, "MBW-5"), "top");
  await page.waitForTimeout(300);
  expect(await keysIn(column(page, "To do"))).toEqual(["MBW-5", "MBW-6"]);
  await drag(page, card(page, "MBW-6"), column(page, "In progress"));
  await expect.poll(() => keysIn(column(page, "In progress"))).toEqual(["MBW-6"]);
});

test("S6-11 a card is one link with a full accessible name", async ({ page }) => {
  await openBoard(page);
  const link = card(page, "MBW-5");
  await expect(link).toHaveAccessibleName(
    /^MBW-5, Set up the domain and hosting, status To do, priority Urgent, due .+$/,
  );
  await expect(link.locator("a, button, input")).toHaveCount(0);
});

test("S6-14 the board scrolls sideways inside itself; the page never does", async ({ page }) => {
  for (const width of [1024, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await openBoard(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});

test("S6-15 moving into Done sets the completion time; moving out clears it", async ({ page }) => {
  await openBoard(page);
  await pickMove(page, "MBW-6", "Done");
  await expect.poll(async () => (await storedTask(page, 6)).completedAt).not.toBeNull();
  await pickMove(page, "MBW-6", "To do");
  await expect.poll(async () => (await storedTask(page, 6)).completedAt).toBeNull();
});

test("S6-16 the board passes axe while a card is picked up", async ({ page }) => {
  for (const theme of ["light", "dark"]) {
    await page.addInitScript((value) => localStorage.setItem("opentrack.theme", value), theme);
    await openBoard(page);
    await card(page, "MBW-9").focus();
    await page.keyboard.press("Space");
    await expect(page.getByText(/^Picked up MBW-9/)).toBeAttached();
    await afterPickUp(page);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    await page.keyboard.press("Escape");
  }
});

test("S6-18 in the drawer, s opens the status menu; off when shortcuts are off", async ({
  page,
}) => {
  await openBoard(page, "?task=MBW-1");
  await expect(page.getByLabel("Task title")).toHaveValue("Design the home page");
  await page.getByRole("complementary", { name: "Task MBW-1" }).focus();
  await page.keyboard.press("s");
  await expect(page.getByRole("menuitemradio", { name: "Done" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.setViewportSize({ width: 1024, height: 768 });
  const dialog = page.getByRole("dialog", { name: "Task MBW-1" });
  await dialog.getByRole("button", { name: "Close task" }).focus();
  await page.keyboard.press("s");
  await expect(page.getByRole("menuitemradio", { name: "Done" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("./#/settings");
  await page.getByLabel("Use single-key shortcuts").uncheck();
  await openBoard(page, "?task=MBW-1");
  await page
    .getByRole("dialog", { name: "Task MBW-1" })
    .getByRole("button", { name: "Close task" })
    .focus();
  await page.keyboard.press("s");
  await expect(page.getByRole("menuitemradio", { name: "Done" })).toHaveCount(0);
});

test("S6-19 dropping where a card was changes nothing; an empty column accepts a card", async ({
  page,
}) => {
  await openBoard(page);
  const before = await storedTask(page, 5);
  await drag(page, card(page, "MBW-5"), card(page, "MBW-5"));
  await page.waitForTimeout(300);
  expect((await storedTask(page, 5)).updatedAt).toBe(before.updatedAt);

  await pickMove(page, "MBW-1", "Done");
  await expect.poll(() => keysIn(column(page, "In progress"))).toEqual([]);
  await drag(page, card(page, "MBW-9"), column(page, "In progress"));
  await expect.poll(() => keysIn(column(page, "In progress"))).toEqual(["MBW-9"]);
});

test("S6-20 a click or Enter opens a card; Ctrl/Cmd+click opens a new tab", async ({
  page,
  context,
}) => {
  await openBoard(page);
  await card(page, "MBW-6").click();
  await expect(page.getByLabel("Task title")).toHaveValue("Add a WhatsApp order button");
  await page.keyboard.press("Escape");
  await card(page, "MBW-8").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Task title")).toHaveValue("Onam special banner");
  await page.keyboard.press("Escape");
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    card(page, "MBW-9").click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(tab.getByLabel("Task title")).toHaveValue("Update the Google Business profile");
});

test("S6-21 columns have quick add; c adds to the first column", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: "Add a task to Done" }).click();
  const input = page.getByRole("textbox", { name: "Add a task to Done" });
  await input.fill("Hand over the logins");
  await input.press("Enter");
  await expect(card(page, "MBW-12")).toBeVisible();
  expect(await keysIn(column(page, "Done"))).toContain("MBW-12");

  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("c");
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" })).toBeFocused();
});

test("S6-22 filters apply to every column; a status filter shows only its columns", async ({
  page,
}) => {
  await openBoard(page);
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("design");
  await expect.poll(() => keysIn(board(page))).toEqual(["MBW-1"]);
  await page.getByRole("button", { name: "Clear filters" }).click();
  await page
    .getByRole("search", { name: "Filter tasks" })
    .getByRole("button", { name: "Status" })
    .click();
  await page.getByRole("menuitemcheckbox", { name: "Done" }).click();
  await page.keyboard.press("Escape");
  await expect(board(page).getByRole("region")).toHaveCount(1);
  // Switching views keeps the filters.
  await page.getByRole("link", { name: "List" }).click();
  await expect(page).toHaveURL(/status=/);
});

test("S6-23 with reduced motion, cards move without animation", async ({ page }) => {
  for (const reducedMotion of ["no-preference", "reduce"] as const) {
    await page.emulateMedia({ reducedMotion });
    await openBoard(page);
    await card(page, "MBW-5").focus();
    await page.keyboard.press("Space");
    await expect(page.getByText(/^Picked up MBW-5/)).toBeAttached();
    await afterPickUp(page);
    await page.keyboard.press("ArrowDown");
    const transition = await column(page, "To do")
      .locator("li")
      .nth(1)
      .evaluate((el) => (el as HTMLElement).style.transition);
    if (reducedMotion === "reduce") expect(transition).toBe("");
    else expect(transition).toContain("transform");
    await page.keyboard.press("Escape");
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("S6-13 one column at a time, with a column switcher", async ({ page }) => {
    await openBoard(page);
    const tabs = page.getByRole("tablist", { name: "Statuses" });
    await expect(tabs.getByRole("tab", { name: /Backlog/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(board(page).getByRole("region")).toHaveCount(0); // the column is a tab panel
    await expect(page.getByRole("tabpanel")).toContainText("Onam special banner");
    await tabs.getByRole("tab", { name: /Done/ }).click();
    await expect(page.getByRole("tabpanel")).toContainText("Collect the menu and prices");
    await tabs.getByRole("tab", { name: /Done/ }).press("ArrowLeft");
    await expect(tabs.getByRole("tab", { name: /In progress/ })).toBeFocused();
  });

  test("S6-04 a long press drags a card", async ({ page }) => {
    await page.goto("./#/projects/MBW/board");
    await page
      .getByRole("tablist", { name: "Statuses" })
      .getByRole("tab", { name: /To do/ })
      .click();
    const a = await card(page, "MBW-7").boundingBox();
    const b = await card(page, "MBW-5").boundingBox();
    if (!a || !b) throw new Error("not visible");
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    await touch("touchStart", a.x + 40, a.y + a.height / 2);
    await page.waitForTimeout(350); // longer than the 200 ms press that starts a drag
    for (let i = 1; i <= 10; i++) {
      await touch("touchMove", a.x + 40, a.y + a.height / 2 + ((b.y - a.y - 10) * i) / 10);
    }
    await touch("touchEnd", 0, 0);
    await expect
      .poll(() => keysIn(page.getByRole("tabpanel")))
      .toEqual(["MBW-7", "MBW-5", "MBW-6"]);
  });

  test("S6-25 a project opens on the list on phones", async ({ page }) => {
    await page.goto("./#/projects/MBW");
    await expect(page.getByRole("link", { name: "List" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("table").first()).toBeVisible();
  });
});

test("S6-25 a project opens on the board on wider screens", async ({ page }) => {
  await page.goto("./");
  await page
    .getByRole("main")
    .getByRole("link", { name: /Malabar Bakes website/ })
    .click();
  await expect(page).toHaveURL(/#\/projects\/MBW$/);
  await expect(page.getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");
  await expect(board(page)).toBeVisible();
});
