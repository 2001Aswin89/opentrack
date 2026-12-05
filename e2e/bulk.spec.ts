import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Bulk actions in the list (docs/TEST-PLAN.md S56-01 to S56-05). */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, name: string) =>
  main(page).getByRole("region", { name: new RegExp(`^${name}, \\d+$`) });
const bar = (page: Page) => page.getByRole("region", { name: "Selected tasks" });
const select = (page: Page, key: string) =>
  main(page).getByRole("checkbox", { name: new RegExp(`^Select ${key},`) });
const notice = (page: Page, text: string) => page.locator("li").filter({ hasText: text });

test("S56-01 ticking tasks shows the bar; a group's box selects it all; Clear and Escape empty it", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list");
  await expect(bar(page)).toHaveCount(0);

  await select(page, "MBW-5").check();
  await expect(bar(page).getByText("1 selected")).toBeVisible();
  for (const name of ["Status", "Priority", "Delete…", "Clear selection"]) {
    await expect(bar(page).getByRole("button", { name })).toBeVisible();
  }

  // Some of To do selected: its box is mixed; ticking it selects the whole group.
  const todo = group(page, "To do").getByRole("checkbox", { name: "Select every task in To do" });
  await expect(todo).not.toBeChecked();
  expect(await todo.evaluate((box: HTMLInputElement) => box.indeterminate)).toBe(true);
  await todo.click();
  await expect(todo).toBeChecked();
  await expect(bar(page).getByText("3 selected")).toBeVisible();

  await bar(page).getByRole("button", { name: "Clear selection" }).click();
  await expect(bar(page)).toHaveCount(0);
  await expect(select(page, "MBW-5")).not.toBeChecked();

  await select(page, "MBW-6").check();
  await bar(page).getByRole("button", { name: "Status" }).focus();
  await page.keyboard.press("Escape");
  await expect(bar(page)).toHaveCount(0);
});

test("S56-01 an archived project's list has no checkboxes", async ({ page }) => {
  await page.goto("./#/projects/MBW/settings");
  await page.getByRole("button", { name: "Archive project…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await page.goto("./#/projects/MBW/list");
  await expect(page.getByText("This project is archived")).toBeVisible();
  await expect(group(page, "To do")).toBeVisible();
  await expect(main(page).getByRole("checkbox")).toHaveCount(0);
});

test("S56-02 a status for every selected task, and Undo puts each back", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await select(page, "MBW-5").check();
  await select(page, "MBW-7").check();
  await bar(page).getByRole("button", { name: "Status" }).click();
  await page.getByRole("menuitem", { name: "In progress" }).click();

  await expect(notice(page, "2 tasks moved to In progress.")).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  const progress = group(page, "In progress");
  await expect(progress.getByRole("link", { name: "Set up the domain and hosting" })).toBeVisible();
  await expect(progress.getByRole("link", { name: "Write the ‘Our story’ page" })).toBeVisible();

  await notice(page, "2 tasks moved to In progress.").getByRole("button", { name: "Undo" }).click();
  await expect(notice(page, "2 tasks put back.")).toBeVisible();
  const todo = group(page, "To do");
  await expect(todo.getByRole("link", { name: "Set up the domain and hosting" })).toBeVisible();
  await expect(todo.getByRole("link", { name: "Write the ‘Our story’ page" })).toBeVisible();
});

test("S56-03 a priority for every selected task, and Undo puts each back", async ({ page }) => {
  await page.goto("./#/projects/MBW/list?group=priority");
  await select(page, "MBW-5").check();
  await select(page, "MBW-6").check();
  await bar(page).getByRole("button", { name: "Priority" }).click();
  await page.getByRole("menuitem", { name: "Low" }).click();

  await expect(notice(page, "2 tasks set to Low priority.")).toBeVisible();
  const low = group(page, "Low");
  await expect(low.getByRole("link", { name: "Set up the domain and hosting" })).toBeVisible();
  await expect(low.getByRole("link", { name: "Add a WhatsApp order button" })).toBeVisible();

  await notice(page, "2 tasks set to Low priority.").getByRole("button", { name: "Undo" }).click();
  await expect(notice(page, "2 tasks put back.")).toBeVisible();
  await expect(
    group(page, "Urgent").getByRole("link", { name: "Set up the domain and hosting" }),
  ).toBeVisible();
  await expect(
    group(page, "Medium").getByRole("link", { name: "Add a WhatsApp order button" }),
  ).toBeVisible();
});

test("S56-04 Delete asks once, deletes them all, and Undo restores them", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await select(page, "MBW-7").check();
  await select(page, "MBW-8").check();
  await select(page, "MBW-9").check();
  await bar(page).getByRole("button", { name: "Delete…" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete 3 tasks?" });
  await dialog.getByRole("button", { name: "Delete 3 tasks" }).click();

  await expect(notice(page, "3 tasks deleted.")).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  for (const key of ["MBW-7", "MBW-8", "MBW-9"]) {
    await expect(select(page, key)).toHaveCount(0);
  }

  await notice(page, "3 tasks deleted.").getByRole("button", { name: "Undo" }).click();
  await expect(notice(page, "3 tasks put back.")).toBeVisible();
  for (const key of ["MBW-7", "MBW-8", "MBW-9"]) {
    await expect(select(page, key)).toBeVisible();
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`S56-05 a selection has no WCAG 2.1 AA violations (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
    await page.goto("./#/projects/MBW/list");
    await select(page, "MBW-5").check();
    await expect(bar(page)).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("S56-05 on a phone the bar sits above the add bar, with no sideways scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./#/projects/MBW/list");
  await select(page, "MBW-5").check();
  const box = await bar(page).boundingBox();
  const add = await page
    .getByRole("textbox", { name: /^Add a task to / })
    .last()
    .boundingBox();
  expect(box && add && box.y + box.height <= add.y).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

const dueOf = (page: Page, key: string) =>
  main(page).getByRole("button", { name: new RegExp(`^Due date of ${key}:`) });

test("S57-01 a due date for every selected task, and Undo puts each date back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#/projects/MBW/list");
  // MBW-6 is due in 5 days; MBW-7 has no date.
  const before = await dueOf(page, "MBW-6").getAttribute("aria-label");
  await expect(dueOf(page, "MBW-7")).toHaveAccessibleName("Due date of MBW-7: No due date");

  await select(page, "MBW-6").check();
  await select(page, "MBW-7").check();
  await bar(page).getByRole("button", { name: "Due date" }).click();
  await page.getByRole("menuitem", { name: "Tomorrow" }).click();
  await expect(notice(page, "2 tasks now due ")).toBeVisible();
  for (const key of ["MBW-6", "MBW-7"]) {
    // Tomorrow is within the two "due soon" days.
    await expect(dueOf(page, key)).toHaveAccessibleName(
      new RegExp(`^Due date of ${key}: Due soon,`),
    );
  }

  await notice(page, "2 tasks now due ").getByRole("button", { name: "Undo" }).click();
  await expect(notice(page, "2 tasks put back.")).toBeVisible();
  await expect(dueOf(page, "MBW-6")).toHaveAccessibleName(before ?? "");
  await expect(dueOf(page, "MBW-7")).toHaveAccessibleName("Due date of MBW-7: No due date");

  // No due date clears it.
  await select(page, "MBW-6").check();
  await bar(page).getByRole("button", { name: "Due date" }).click();
  await page.getByRole("menuitem", { name: "No due date" }).click();
  await expect(notice(page, "1 task no longer has a due date.")).toBeVisible();
  await expect(dueOf(page, "MBW-6")).toHaveAccessibleName("Due date of MBW-6: No due date");
});

test("S57-02 x selects the focused task, from its link or its row, but not while typing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#/projects/MBW/list");
  await main(page).locator('[data-task-link="MBW-5"]').focus();
  await page.keyboard.press("x");
  await expect(select(page, "MBW-5")).toBeChecked();
  await expect(bar(page).getByText("1 selected")).toBeVisible();
  await page.keyboard.press("x");
  await expect(select(page, "MBW-5")).not.toBeChecked();
  await expect(bar(page)).toHaveCount(0);

  // From a control in the row.
  await main(page)
    .getByRole("button", { name: /^Priority of MBW-6/ })
    .focus();
  await page.keyboard.press("x");
  await expect(select(page, "MBW-6")).toBeChecked();

  // Typing an x in the search changes nothing.
  await main(page).getByRole("searchbox", { name: "Search tasks" }).focus();
  await page.keyboard.type("x");
  await expect(bar(page).getByText("1 selected")).toBeVisible();

  await main(page).getByRole("searchbox", { name: "Search tasks" }).fill("");
  await main(page).getByRole("searchbox", { name: "Search tasks" }).blur();
  await page.keyboard.press("?");
  await expect(
    page
      .getByRole("dialog", { name: "Keyboard shortcuts" })
      .getByText("Select the task, for changing several at once (list)"),
  ).toBeVisible();
});

test("S57-03 j and k move from the row whose control has focus", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#/projects/MBW/list");
  await main(page)
    .getByRole("button", { name: /^Priority of MBW-6/ })
    .focus();
  await page.keyboard.press("j");
  await expect(main(page).locator('[data-task-link="MBW-7"]')).toBeFocused();
  await main(page)
    .getByRole("button", { name: /^Priority of MBW-7/ })
    .focus();
  await page.keyboard.press("k");
  await expect(main(page).locator('[data-task-link="MBW-6"]')).toBeFocused();
});
