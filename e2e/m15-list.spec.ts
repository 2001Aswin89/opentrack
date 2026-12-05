import { expect, test, type Page } from "@playwright/test";

/** M1.5 step 3: list grouping and columns (docs/TEST-PLAN.md, S11-01 to S11-05). */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, name: string) =>
  main(page).getByRole("region", { name: new RegExp(`^${name}, \\d+$`) });
/** Each group's name for screen readers, such as "Urgent, 1", in page order. */
const groupLabels = (page: Page) =>
  main(page).locator("section[aria-labelledby] h2 .sr-only").allTextContents();
const PRIORITY_GROUPS = ["Urgent", "High", "Medium", "Low", "No priority"];

async function groupBy(page: Page, option: string) {
  await main(page)
    .getByRole("button", { name: /^Group by:/ })
    .click();
  await page.getByRole("menuitemradio", { name: option }).click();
}

/** The count in a group's heading, and the rows it shows once open. */
async function countAndRows(page: Page, name: string) {
  const region = group(page, name);
  const label = await region.locator("h2 .sr-only").textContent();
  const count = Number(label?.match(/, (\d+)$/)?.[1]);
  const rows = await region.locator('[role="row"]:has([role="cell"])').count();
  return { count, rows };
}

test("S11-01 grouping is chosen from a menu and kept in the address", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await expect(group(page, "Backlog")).toBeVisible();
  await groupBy(page, "Priority");
  await expect(page).toHaveURL(/group=priority/);
  await expect(group(page, "Urgent")).toBeVisible();
  await page.reload();
  await expect(group(page, "Urgent")).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Group by: Priority" })).toBeVisible();
  await groupBy(page, "Status");
  await expect(page).not.toHaveURL(/group=/);
  await expect(group(page, "Backlog")).toBeVisible();
});

test("S11-02 priority groups run from Urgent to No priority, with counts that follow filters", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?group=priority");
  await expect(group(page, "Urgent")).toBeVisible();
  const names = (await groupLabels(page)).map((label) => label.replace(/, \d+$/, ""));
  expect(names).toEqual(PRIORITY_GROUPS);
  let total = 0;
  for (const name of PRIORITY_GROUPS) {
    const { count, rows } = await countAndRows(page, name);
    expect(rows, name).toBe(count);
    total += count;
  }
  expect(total).toBeGreaterThan(5);

  // Search narrows the counts too; an empty group says so.
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("domain");
  await expect(group(page, "Urgent")).toHaveAccessibleName("Urgent, 1");
  await expect(group(page, "High")).toHaveAccessibleName("High, 0");
  await expect(group(page, "High").getByText("No tasks")).toBeVisible();

  // Groups collapse, and that is kept in the address.
  await main(page)
    .getByRole("button", { name: /^Urgent/, expanded: true })
    .click();
  await expect(page).toHaveURL(/collapsed=priority-4/);
  await expect(group(page, "Urgent").locator('[role="table"]')).toHaveCount(0);
});

test("S11-03 without grouping, one list holds every matching task", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?group=none");
  const all = group(page, "All tasks");
  await expect(all).toBeVisible();
  const { count, rows } = await countAndRows(page, "All tasks");
  expect(rows).toBe(count);
  expect(count).toBeGreaterThan(5);
  // The status filter still applies.
  await page.goto("./#/projects/MBW/list?group=none");
  await page
    .getByRole("search", { name: "Filter tasks" })
    .getByRole("button", { name: "Status" })
    .click();
  await page.getByRole("menuitemcheckbox", { name: "To do" }).click();
  await page.keyboard.press("Escape");
  await expect(group(page, "All tasks")).toHaveAccessibleName("All tasks, 3");
  await expect(group(page, "All tasks").locator('[role="row"]:has([role="cell"])')).toHaveCount(3);
});

test("S11-04 quick add in a priority group, or with no grouping", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?group=priority");
  await main(page).getByRole("button", { name: "Add a task with priority High" }).click();
  const input = page.getByRole("textbox", { name: "Add a task with priority High" }).first();
  await input.fill("Print the flyers");
  await input.press("Enter");
  await expect(group(page, "High").getByRole("link", { name: "Print the flyers" })).toBeVisible();
  await group(page, "High").getByRole("link", { name: "Print the flyers" }).click();
  await expect(page.getByRole("button", { name: /^Priority/ }).last()).toContainText("High");
  await expect(page.getByRole("button", { name: /^Status/ }).last()).toContainText("Backlog");

  await page.goto("./#/projects/MBW/list?group=none");
  await main(page).getByRole("button", { name: "Add a task", exact: true }).click();
  const plain = page.getByRole("textbox", { name: "Add a task", exact: true }).first();
  await plain.fill("Order the banner stand");
  await plain.press("Enter");
  await expect(
    group(page, "All tasks").getByRole("link", { name: "Order the banner stand" }),
  ).toBeVisible();
});

test("S11-05 columns can be hidden, per project, and the choice is kept", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#/projects/MBW/list");
  const backlog = group(page, "Backlog");
  const headers = () => backlog.locator('[role="columnheader"]').allTextContents();
  // Seven columns, plus the selection column (S56-01), which has a checkbox and no text.
  await expect(backlog.locator('[role="columnheader"]')).toHaveCount(8);

  await main(page).getByRole("button", { name: "Columns" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Updated" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Key" }).click();
  // The title has no switch: it always shows.
  await expect(page.getByRole("menuitemcheckbox", { name: "Title" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  expect(await headers()).toEqual(["", "Title", "Status", "Priority", "Assignee", "Due date"]);
  await expect(
    backlog.locator('[role="row"]:has([role="cell"])').first().locator('[role="cell"]'),
  ).toHaveCount(6);

  await page.reload();
  await expect(backlog.locator('[role="columnheader"]')).toHaveCount(6);

  // Another project keeps its own columns.
  await page.goto("./#/projects/ATL/list");
  await expect(group(page, "Backlog").locator('[role="columnheader"]')).toHaveCount(8);
});
