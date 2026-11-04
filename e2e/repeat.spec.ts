import { expect, test, type Page } from "@playwright/test";

/** Repeating tasks in the app (docs/TEST-PLAN.md S53-06). */

const main = (page: Page) => page.getByRole("main");
const panel = (page: Page) =>
  page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));

async function choose(page: Page, field: RegExp, option: string) {
  await panel(page).getByRole("button", { name: field }).click();
  await page.getByRole("menuitemradio", { name: option }).click();
}

test("S53-06 a weekly task shows its mark, and completing it adds the next one", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/board?task=MBW-6");
  await expect(panel(page).getByLabel("Task title")).toHaveValue("Add a WhatsApp order button");
  await choose(page, /^Repeat: Does not repeat/, "Every week");
  await expect(panel(page).getByRole("button", { name: /^Repeat: Every week/ })).toBeVisible();
  const card = (key: string) => main(page).getByRole("link", { name: new RegExp(`^${key},`) });
  await expect(card("MBW-6")).toContainText("Repeats every week");

  await choose(page, /^Status: /, "Done");
  // The next one is in the first column, with the repeat, and the history says which it is.
  const backlog = main(page).getByRole("region", { name: /^Backlog/ });
  const next = backlog.getByRole("link", { name: /Add a WhatsApp order button/ });
  await expect(next).toBeVisible();
  await expect(next).toContainText("Repeats every week");
  await panel(page)
    .getByRole("button", { name: /History/ })
    .click();
  await expect(panel(page).getByText(/^Completed; the next one is MBW-\d+, due /)).toBeVisible();
  await expect(panel(page).getByRole("button", { name: /^Repeat: Does not repeat/ })).toBeVisible();

  // Clearing the repeat on the new one leaves it a plain task.
  await next.click();
  await choose(page, /^Repeat: Every week/, "Does not repeat");
  await expect(next).not.toContainText("Repeats");
});
