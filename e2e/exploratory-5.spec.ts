import { expect, test } from "@playwright/test";

/** Exploratory round 5 (docs/TEST-PLAN.md S49-01): sharing a task from its drawer. */

for (const view of ["list", "board"] as const) {
  test(`S49-01 the drawer copies a link to its task (${view})`, async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    // A filter is on; the copied link leaves it out.
    await page.goto(`./#/projects/MBW/${view}?priority=3&task=MBW-1`);
    await expect(page.getByLabel("Task title")).toHaveValue("Design the home page");
    await page.getByRole("button", { name: "Copy link to MBW-1" }).click();
    await expect(page.getByText("Link to MBW-1 copied.").first()).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.endsWith(`/opentrack/demo/#/projects/MBW/${view}?task=MBW-1`), copied).toBe(true);

    // The link opens the same task.
    await page.goto(copied);
    await expect(page.getByLabel("Task title")).toHaveValue("Design the home page");
  });
}
