import { expect, test, type Page } from "@playwright/test";

/** Duplicating a task (docs/TEST-PLAN.md S52-01). */

const main = (page: Page) => page.getByRole("main");
const panel = (page: Page) =>
  page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));

test("S52-01 Duplicate in the drawer copies the task and its subtasks, all open", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list?task=MBW-1");
  await expect(panel(page).getByLabel("Task title")).toHaveValue("Design the home page");
  await panel(page).getByRole("button", { name: "Duplicate" }).click();
  const notice = page.getByText(/^MBW-1 duplicated as MBW-\d+\.$/).first();
  await expect(notice).toBeVisible();
  const copyKey = /as (MBW-\d+)\./.exec((await notice.textContent()) ?? "")?.[1];
  expect(copyKey).toBeDefined();

  await page.getByRole("button", { name: "Open" }).click();
  await expect(page).toHaveURL(new RegExp(`task=${copyKey}$`));
  const copy = panel(page);
  await expect(copy.getByLabel("Task title")).toHaveValue("Design the home page");
  await expect(copy.getByText("Design", { exact: true }).first()).toBeVisible();
  // Three subtasks, none done (the original has one done).
  await expect(copy.getByText("0 of 3 subtasks done")).toBeVisible();
  await expect(copy.getByText("No comments yet.")).toBeVisible();
});

test("S52-01 a done task's copy starts open, from the board card's menu", async ({ page }) => {
  await page.goto("./#/projects/MBW/board");
  await page.getByRole("button", { name: "More actions for MBW-10", exact: true }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByText(/^MBW-10 duplicated as MBW-\d+\.$/).first()).toBeVisible();
  const backlog = main(page).getByRole("region", { name: /^Backlog/ });
  await expect(backlog.getByRole("link", { name: /Collect the menu and prices/ })).toBeVisible();
});
