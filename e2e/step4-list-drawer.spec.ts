import { expect, test, type Page } from "@playwright/test";

import { bigProjectData, useDemoData } from "./fixtures";

/**
 * M1 step 4: the list view and the task drawer (docs/TEST-PLAN.md, S4-01 to S4-28, L-11, L-12).
 * The default viewport is 1280 px wide, where the drawer sits beside the list.
 */

const group = (page: Page, status: string) =>
  page.getByRole("main").getByRole("region", { name: new RegExp(`^${status}\\b`) });
const row = (page: Page, title: string) =>
  page
    .getByRole("main")
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: title }) });
const drawer = (page: Page, key: string) =>
  page
    .getByRole("complementary", { name: `Task ${key}` })
    .or(page.getByRole("dialog", { name: `Task ${key}` }));
const toast = (page: Page, text: string) => page.locator("li").filter({ hasText: text });

async function chooseFromMenu(page: Page, button: RegExp, option: string) {
  await page.getByRole("button", { name: button }).first().click();
  await page.getByRole("menuitemradio", { name: option }).click();
  // Like a person, wait for the menu to close before the next action.
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test("S4-01 the list shows tasks grouped by status with their details", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  for (const [status, count] of [
    ["Backlog", 2],
    ["To do", 3],
    ["In progress", 1],
    ["Done", 2],
  ] as const) {
    await expect(group(page, status).getByRole("row")).toHaveCount(count + 1); // + header
  }
  const designRow = row(page, "Design the home page");
  await expect(designRow).toContainText("MBW-1");
  await expect(designRow).toContainText("Design");
  await expect(designRow.getByText("1 of 3 subtasks done")).toBeAttached();
  await expect(
    designRow.getByRole("button", { name: /^Status of MBW-1: In progress/ }),
  ).toBeVisible();
  await expect(
    designRow.getByRole("button", { name: /Priority of MBW-1: High/ }).last(),
  ).toBeVisible();
  await expect(designRow.getByRole("button", { name: /^Assignee of MBW-1: Me/ })).toBeVisible();
  // The Updated column shows on wide lists only (DESIGN.md 9).
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect(designRow.getByText(/ago|now/)).toBeVisible();
  // Board order inside a group.
  await expect(group(page, "To do").getByRole("link")).toHaveText([
    "Set up the domain and hosting",
    "Add a WhatsApp order button",
    "Write the ‘Our story’ page",
  ]);
});

test("S4-02 groups collapse, and the collapsed state is in the URL", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const toggle = page.getByRole("button", { name: /^Backlog/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(row(page, "Onam special banner")).toHaveCount(0);
  await expect(page).toHaveURL(/collapsed=/);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Backlog/ })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await page.getByRole("button", { name: /^Backlog/ }).click();
  await expect(row(page, "Onam special banner")).toBeVisible();
});

test("S4-03 headers sort the list, the URL keeps it, and it can be reset", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const todo = group(page, "To do");
  await todo.getByRole("button", { name: "Due date", exact: true }).click();
  await expect(page).toHaveURL(/sort=due&dir=asc/);
  await expect(todo.getByRole("columnheader", { name: "Due date" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  // Overdue first, undated last.
  await expect(todo.getByRole("link")).toHaveText([
    "Set up the domain and hosting",
    "Add a WhatsApp order button",
    "Write the ‘Our story’ page",
  ]);
  await todo.getByRole("button", { name: "Due date", exact: true }).click();
  await expect(page).toHaveURL(/sort=due&dir=desc/);
  await expect(todo.getByRole("link")).toHaveText([
    "Add a WhatsApp order button",
    "Set up the domain and hosting",
    "Write the ‘Our story’ page",
  ]);

  await page.reload();
  await expect(page.getByText("Sorted by due date, descending")).toBeVisible();
  await page.getByRole("button", { name: "Back to board order" }).click();
  await expect(page).not.toHaveURL(/sort=/);
});

test("S4-05 changing the status in a row moves the task to its new group", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await chooseFromMenu(page, /^Status of MBW-6:/, "Done");
  await expect(
    group(page, "Done").getByRole("link", { name: "Add a WhatsApp order button" }),
  ).toBeVisible();
  await expect(group(page, "To do").getByRole("row")).toHaveCount(3);
  await expect(page.getByRole("button", { name: /^Done/ })).toContainText("3");
});

test("S4-06 priority and due date edits save at once and survive a reload", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await chooseFromMenu(page, /^Priority of MBW-9: No priority/, "Urgent");
  // Rows show the date as a button that turns into the date field when used (docs/PERFORMANCE.md).
  await page.getByRole("button", { name: /^Due date of MBW-9:/ }).click();
  await page.getByLabel("Due date of MBW-9", { exact: true }).fill("2027-01-15");
  await page.reload();
  await expect(
    page.getByRole("button", { name: /^Priority of MBW-9: Urgent/ }).first(),
  ).toBeAttached();
  // Shown as dates are shown elsewhere, in the page's own locale ("15 Jan 2027").
  const date = await page.evaluate(() =>
    new Date(2027, 0, 15).toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
  );
  await expect(page.getByRole("button", { name: `Due date of MBW-9: Due ${date}` })).toBeVisible();
});

test("S4-08 a task title is a real link that opens the task in a new tab", async ({
  page,
  context,
}) => {
  await page.goto("./#/projects/MBW/list");
  const link = page.getByRole("link", { name: "Design the home page" });
  await expect(link).toHaveAttribute("href", "#/projects/MBW/list?task=MBW-1");
  const [tab] = await Promise.all([
    context.waitForEvent("page"),
    link.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(drawer(tab, "MBW-1")).toBeVisible();
});

test("S4-09 a task link opens the drawer on first load, and Back closes it", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("link", { name: "Design the home page" }).click();
  await expect(page).toHaveURL(/task=MBW-1/);
  await expect(drawer(page, "MBW-1").getByLabel("Task title")).toHaveValue("Design the home page");
  await page.goBack();
  await expect(drawer(page, "MBW-1")).toHaveCount(0);

  await page.goto("./#/projects/MBW/board?task=MBW-5");
  await expect(drawer(page, "MBW-5").getByLabel("Task title")).toHaveValue(
    "Set up the domain and hosting",
  );
});

test("S4-10 an unknown task in the URL shows a not-found message in the drawer", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-999");
  await expect(drawer(page, "MBW-999").getByText("Task not found")).toBeVisible();
});

test("S4-11 the title edits in place; an empty title is refused", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  const title = drawer(page, "MBW-9").getByLabel("Task title");
  await title.fill("Update the Google Business profile and photos");
  await title.press("Enter");
  await expect(
    page.getByRole("link", { name: "Update the Google Business profile and photos" }),
  ).toBeVisible();
  await title.fill("");
  await title.press("Enter");
  await expect(drawer(page, "MBW-9").getByText("Enter a task title.")).toBeVisible();
});

test("S4-12 the description saves while you type and is announced", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  const panel = drawer(page, "MBW-9");
  await panel.getByLabel("Description").fill("New photos from the shop, and opening hours.");
  await expect(panel.getByText("Saved")).toBeVisible();
  await page.reload();
  await expect(drawer(page, "MBW-9").getByLabel("Description")).toHaveValue(
    "New photos from the shop, and opening hours.",
  );
});

test("S4-14 an edit started before another tab's save offers Reload and Keep my change", async ({
  page,
  context,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  const panel = drawer(page, "MBW-9");
  // This tab starts editing the title...
  await panel.getByLabel("Task title").fill("My new title");

  // ...and meanwhile another tab saves a description.
  const other = await context.newPage();
  await other.goto("./#/projects/MBW/list?task=MBW-9");
  await drawer(other, "MBW-9").getByLabel("Description").fill("From the other tab");
  await expect(drawer(other, "MBW-9").getByText("Saved")).toBeVisible();

  // Untouched fields follow the other tab; the title edit conflicts when saved.
  await expect(panel.getByLabel("Description")).toHaveValue("From the other tab");
  await panel.getByLabel("Task title").press("Enter");
  await expect(panel.getByRole("alert")).toContainText("changed somewhere else");
  await expect(panel.getByLabel("Task title")).toHaveValue("My new title");
  await panel.getByRole("button", { name: "Keep my change" }).click();
  await expect(panel.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "My new title" })).toBeVisible();
  await expect(panel.getByLabel("Description")).toHaveValue("From the other tab");
});

test("S4-16 labels: pick, create inline and remove; an existing name is offered, not duplicated", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  const panel = drawer(page, "MBW-9");
  await panel.getByRole("button", { name: /^Labels:/ }).click();
  const picker = page.getByRole("dialog", { name: "Labels" });
  await picker.getByRole("checkbox", { name: "Admin" }).check();
  await picker.getByLabel("Find or create a label").fill("design");
  await expect(picker.getByRole("button", { name: /Create label/ })).toHaveCount(0);
  await picker.getByLabel("Find or create a label").fill("Photos");
  await picker.getByRole("button", { name: "Create label “Photos”" }).click();
  await expect(picker.getByRole("checkbox", { name: "Photos" })).toBeChecked();
  await picker.getByRole("checkbox", { name: "Admin" }).uncheck();
  await page.keyboard.press("Escape");
  await expect(row(page, "Update the Google Business profile")).toContainText("Photos");
  await expect(row(page, "Update the Google Business profile")).not.toContainText("Admin");
});

test("S4-17 subtasks can be added and checked off, and progress updates", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-1");
  const panel = drawer(page, "MBW-1");
  const add = panel.getByLabel("Add a subtask");
  await add.fill("Contact form");
  await add.press("Enter");
  await expect(add).toBeFocused();
  await expect(add).toHaveValue("");
  await add.fill("Accessibility check");
  await add.press("Enter");
  await expect(panel.getByText("1 of 5 subtasks done")).toBeVisible();

  await panel.getByRole("checkbox", { name: "Mark “Contact form” as done" }).check();
  await expect(panel.getByText("2 of 5 subtasks done")).toBeVisible();
  await expect(row(page, "Design the home page").getByText("2 of 5 subtasks done")).toBeAttached();
  await panel.getByRole("checkbox", { name: "Mark “Contact form” as not done" }).uncheck();
  await expect(panel.getByText("1 of 5 subtasks done")).toBeVisible();
});

test("S4-18 history lists changes, newest first, when opened", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?task=MBW-6");
  const panel = drawer(page, "MBW-6");
  await chooseFromMenu(page, /^Priority: Medium/, "High");
  await expect(panel.getByRole("button", { name: /^Priority: High/ })).toBeVisible();
  await panel.getByRole("button", { name: "History" }).click();
  const items = panel
    .getByRole("listitem")
    .filter({ hasText: /Created the task|Changed priority/ });
  await expect(items).toHaveText([/Changed priority from Medium to High/, /Created the task/]);
});

test("S4-19 deleting a task asks first, then closes the drawer and removes the row", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  await drawer(page, "MBW-9").getByRole("button", { name: "Delete task…" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete task MBW-9?" });
  await confirm.getByRole("button", { name: "Delete task" }).click();
  await expect(drawer(page, "MBW-9")).toHaveCount(0);
  await expect(row(page, "Update the Google Business profile")).toHaveCount(0);
  await expect(toast(page, "Task MBW-9 deleted.")).toBeVisible();
  await expect(page).not.toHaveURL(/task=/);
});

test("S4-20 in an archived project every edit control is disabled", async ({ page }) => {
  await page.goto("./#/projects/GST/settings");
  await page.getByRole("button", { name: "Archive project…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive project" }).click();
  await page.goto("./#/projects/GST/list?task=GST-1");
  const panel = drawer(page, "GST-1");
  await expect(panel.getByText("This project is archived")).toBeVisible();
  await expect(panel.getByLabel("Task title")).toHaveAttribute("readonly", "");
  await expect(panel.getByRole("button", { name: /^Status:/ })).toBeDisabled();
  await expect(panel.getByRole("button", { name: "Delete task…" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Priority of GST-1:/ }).last()).toBeDisabled();
});

test.describe("a project with many tasks", () => {
  test.beforeEach(async ({ page }) => useDemoData(page, bigProjectData(120)));

  test("S4-21 the list loads more as you scroll, without duplicates or gaps", async ({ page }) => {
    await page.goto("./#/projects/BIG/list");
    const backlog = group(page, "Backlog");
    const more = backlog.getByRole("button", { name: "Show more tasks" });
    // A first page of 25, then pages of 50 (docs/PERFORMANCE.md).
    await expect(backlog.getByRole("link")).toHaveCount(25);
    // A real button too, for keyboard users; scrolling it into view loads the next page.
    await expect(more).toBeEnabled();
    for (const count of [75, 120]) {
      await more.scrollIntoViewIfNeeded();
      await expect(backlog.getByRole("link")).toHaveCount(count);
    }
    await expect(more).toHaveCount(0);
    const titles = await backlog.getByRole("link").allTextContents();
    expect(titles).toEqual(
      Array.from({ length: 120 }, (_, i) => `Bulk task ${String(i + 1).padStart(3, "0")}`),
    );
  });
});

test("S4-22 keyboard only: open a task, edit, close with Escape, focus returns", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list");
  const link = page.getByRole("link", { name: "Add a WhatsApp order button" });
  await link.focus();
  await page.keyboard.press("Enter");
  const panel = drawer(page, "MBW-6");
  await expect(panel).toBeFocused();
  // Tab only once the task has loaded into the panel (a slow CI runner can be a step behind).
  await expect(panel.getByLabel("Task title")).toHaveValue("Add a WhatsApp order button");
  // Copy link and Close in the header (S49-01), then the title.
  await page.keyboard.press("Tab");
  await expect(panel.getByRole("button", { name: "Copy link to MBW-6" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(panel.getByLabel("Task title")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(link).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("S4-23 the drawer fills the screen and the list never scrolls sideways", async ({
    page,
  }) => {
    await page.goto("./#/projects/MBW/list");
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await overflow()).toBe(0);
    await page.getByRole("link", { name: "Design the home page" }).click();
    const panel = page.getByRole("dialog", { name: "Task MBW-1" });
    await expect(panel).toBeVisible();
    const box = await panel.boundingBox();
    expect(box?.width).toBeCloseTo(375, 0);
    expect(await overflow()).toBe(0);
  });
});

test("S4-25 an empty project shows the No tasks yet state", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Empty one");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "List" }).click();
  await expect(page.getByRole("main").getByText("No tasks yet")).toBeVisible();
});

test("S4-26 assign a task to yourself, and unassign it, from the list", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await chooseFromMenu(page, /^Assignee of MBW-9: Unassigned/, "Me");
  await expect(page.getByRole("button", { name: /^Assignee of MBW-9: Me/ })).toBeVisible();
  await chooseFromMenu(page, /^Assignee of MBW-9: Me/, "Unassigned");
  await expect(page.getByRole("button", { name: /^Assignee of MBW-9: Unassigned/ })).toBeVisible();
});

test("S4-27 opening a task keeps the list's sort and collapsed groups", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?sort=priority&dir=desc");
  await page.getByRole("button", { name: /^Done/ }).click();
  await page.getByRole("link", { name: "Set up the domain and hosting" }).click();
  await expect(page).toHaveURL(/sort=priority&dir=desc&collapsed=[^&]+&task=MBW-5/);
  await drawer(page, "MBW-5").getByRole("button", { name: "Close task" }).click();
  await expect(page).toHaveURL(/sort=priority&dir=desc&collapsed=[^&]+$/);
  await expect(page.getByRole("button", { name: /^Done/ })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

test("S4-28 from 1280 px the drawer sits beside the list; narrower, it overlays", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-1");
  await expect(page.getByRole("complementary", { name: "Task MBW-1" })).toBeVisible();
  // The list stays usable: open another task straight from it.
  await page.getByRole("link", { name: "Add a WhatsApp order button" }).click();
  await expect(drawer(page, "MBW-6").getByLabel("Task title")).toHaveValue(
    "Add a WhatsApp order button",
  );

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(page.getByRole("dialog", { name: "Task MBW-6" })).toBeVisible();
});

test("L-11 the list shows a shimmer shaped like its groups while tasks load", async ({ page }) => {
  await page.goto("./?latency=1500#/projects/MBW/list");
  await expect(
    page.getByRole("heading", { level: 1, name: "Malabar Bakes website" }),
  ).toBeVisible();
  const region = page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /^Loading tasks$/ });
  await expect(region.first()).toBeVisible();
  expect(await region.first().locator(".skeleton-shimmer").count()).toBeGreaterThan(4);
  await expect(row(page, "Design the home page")).toBeVisible();
});

test("L-12 the drawer shows a shimmer while its task loads", async ({ page }) => {
  await page.goto("./?latency=1500#/projects/MBW/list?task=MBW-1");
  const loading = page.getByRole("status").filter({ hasText: /^Loading task$/ });
  await expect(loading).toBeVisible();
  expect(await loading.locator(".skeleton-shimmer").count()).toBeGreaterThan(5);
  await expect(drawer(page, "MBW-1").getByLabel("Task title")).toHaveValue("Design the home page");
});
