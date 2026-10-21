import { expect, test } from "@playwright/test";

/** A first visit to the demo shows realistic sample projects (M1 step 2). */

test("S2-19 a first visit shows the sample projects, once", async ({ page }) => {
  await page.goto("./");
  const projects = page.getByRole("main").getByRole("list");
  await expect(projects.getByRole("link")).toHaveText([
    /Asha Textiles logo/,
    /Malabar Bakes website/,
    /Quarterly GST filing/,
  ]);

  await page.reload();
  await expect(projects.getByRole("link")).toHaveCount(3);
});

test("S2-20 the board preview shows tasks by status with their details", async ({ page }) => {
  await page.goto("./#/projects/MBW/board");

  const board = page.getByRole("region", { name: "Board" });
  const inProgress = board.getByRole("region", { name: /^In progress, 1$/ });
  await expect(inProgress.getByText("Design the home page")).toBeVisible();
  await expect(inProgress.getByText("1 of 3 subtasks done")).toBeAttached();
  await expect(inProgress.getByText("Priority: High")).toBeAttached();

  const todo = board.getByRole("region", { name: /^To do, 3$/ });
  await expect(todo.getByText(/^Overdue, due /)).toBeAttached();
  await expect(todo.getByText("Waiting")).toBeVisible();
});

test("S2-21 the list groups tasks by status", async ({ page }) => {
  // Since step 4 the list view is the real list (S4-01); the grouping still holds.
  await page.goto("./#/projects/GST/list");
  const done = page.getByRole("main").getByRole("region", { name: /^Done\b/ });
  await expect(done.getByRole("link")).toHaveText(["Download sales invoices from the billing app"]);
});

for (const view of ["board", "list"]) {
  test(`S2-22 the ${view} preview never scrolls the page sideways on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`./#/projects/MBW/${view}`);
    // On a phone the board shows one column at a time; wait for any task.
    await expect(page.locator("[data-task-link]").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}
