import { expect, test, type Page } from "@playwright/test";

/**
 * M1.5 step 8: the design audit's fixes stay fixed (docs/TEST-PLAN.md S16-02,
 * docs/reviews/2026-10-22-design-audit.md). axe in both themes and the phone layouts are checked
 * by accessibility.spec.ts.
 */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, name: string) =>
  main(page).getByRole("region", { name: new RegExp(`^${name}, \\d+$`) });

/**
 * The vertical centre of what each column header shows (its text or sort button), for the headers
 * showing in a group. Measured on the contents: a header cell itself stretches to the row height.
 */
const headerCentres = (page: Page, name: string) =>
  group(page, name)
    .getByRole("columnheader")
    .evaluateAll((headers) =>
      headers
        .filter((header) => header.getClientRects().length > 0)
        .map((header) => {
          const range = document.createRange();
          range.selectNodeContents(header);
          const box = range.getBoundingClientRect();
          return Math.round(box.top + box.height / 2);
        }),
    );

/** How many lines a task's key wraps to in its row (the narrow layout shows it beside the title). */
const keyLines = (page: Page, key: string) =>
  page.locator(`[data-task-link="${key}"]`).evaluate((link) => {
    const range = document.createRange();
    range.selectNodeContents(link.previousElementSibling!);
    return range.getClientRects().length;
  });

for (const viewport of [
  { name: "desktop", width: 1280, height: 720 },
  { name: "phone", width: 375, height: 667 },
]) {
  test(`S16-02 on a ${viewport.name}, list headers line up and task keys stay whole`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("./#/projects/MBW/list");
    await expect(group(page, "Backlog").getByRole("columnheader").first()).toBeVisible();
    const centres = await headerCentres(page, "Backlog");
    expect(centres.length).toBeGreaterThan(1);
    expect(Math.max(...centres) - Math.min(...centres)).toBeLessThanOrEqual(1);

    // Narrow rows: the key stays on one line beside the title, however long the title is.
    if (viewport.name === "desktop") await page.goto("./#/projects/MBW/list?task=MBW-5");
    expect(await keyLines(page, "MBW-9")).toBe(1);
  });
}

test("S16-02 a row's due date reads like dates elsewhere and fits its column", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const todo = group(page, "To do");
  await expect(
    todo.getByRole("button", { name: /^Due date of MBW-5: Overdue, due / }),
  ).toBeVisible();
  // The longest sample status and "Unassigned" fit their columns at the default columns and width.
  for (const [region, name] of [
    [group(page, "In progress"), /^Status of MBW-1: In progress/],
    [todo, /^Assignee of MBW-6: Unassigned/],
  ] as const) {
    const truncated = await region
      .getByRole("button", { name })
      .locator(".truncate")
      .evaluate((text) => text.scrollWidth > text.clientWidth);
    expect(truncated, String(name)).toBe(false);
  }
});
