import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Saved views (docs/TEST-PLAN.md S59-02 to S59-05). */

const main = (page: Page) => page.getByRole("main");
const filters = (page: Page) => main(page).getByRole("search", { name: /filter/i });
const viewsButton = (page: Page) =>
  filters(page).getByRole("button", { name: /^(Saved views|View: )/ });

/**
 * Waits until no menu is open. A menu that is still closing gives focus back to its button, which
 * would close a menu opened before then (seen on a busy machine).
 */
const menusClosed = (page: Page) => expect(page.getByRole("menu")).toHaveCount(0);

async function filterUrgent(page: Page) {
  await menusClosed(page);
  await filters(page).getByRole("button", { name: "Priority", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Urgent" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/priority=4/);
  await menusClosed(page);
}

async function saveView(page: Page, name: string) {
  await menusClosed(page);
  await viewsButton(page).click();
  await page.getByRole("menuitem", { name: "Save view…" }).click();
  const dialog = page.getByRole("dialog", { name: "Save view" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByText(`View “${name}” saved.`).first()).toBeVisible();
}

test("S59-02 filters saved as a view come back when it is chosen, after a reload too", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./#/projects/MBW/list");
  await filterUrgent(page);
  await saveView(page, "Urgent now");
  await expect(viewsButton(page)).toHaveAccessibleName("View: Urgent now");

  await filters(page).getByRole("button", { name: "Clear filters" }).click();
  await expect(page).not.toHaveURL(/priority=/);
  await expect(viewsButton(page)).toHaveAccessibleName("Saved views");

  await page.reload();
  await viewsButton(page).click();
  await page.getByRole("menuitem", { name: "Urgent now", exact: true }).click();
  await expect(page).toHaveURL(/#\/projects\/MBW\/list\?priority=4$/);
  await expect(filters(page).getByRole("button", { name: "Priority: Urgent" })).toBeVisible();
  await expect(viewsButton(page)).toHaveAccessibleName("View: Urgent now");
});

test("S59-03 views belong to their project, and apply on the board too", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./#/projects/MBW/list");
  await filterUrgent(page);
  await saveView(page, "Urgent now");

  await page.goto("./#/projects/ATL/list");
  await viewsButton(page).click();
  await expect(page.getByText(/^No saved views yet/)).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("./#/projects/MBW/board");
  await viewsButton(page).click();
  await page.getByRole("menuitem", { name: "Urgent now", exact: true }).click();
  await expect(page).toHaveURL(/#\/projects\/MBW\/board\?priority=4$/);
  await expect(filters(page).getByRole("button", { name: "Priority: Urgent" })).toBeVisible();
});

test("S59-04 the view in use can be deleted; with nothing to save, Views says how", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("./#/projects/MBW/list");
  await viewsButton(page).click();
  await expect(page.getByRole("menuitem", { name: "Save view…" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(page.getByText("Filter, sort or group the tasks first.")).toBeVisible();
  await page.keyboard.press("Escape");

  await filterUrgent(page);
  await saveView(page, "Urgent now");
  await viewsButton(page).click();
  await page.getByRole("menuitem", { name: "Delete “Urgent now”" }).click();
  await expect(page.getByText("View “Urgent now” deleted.").first()).toBeVisible();
  await expect(viewsButton(page)).toHaveAccessibleName("Saved views");
  // The menu has finished closing; one opened before then would close with it.
  await expect(page.getByRole("menu")).toHaveCount(0);
  await viewsButton(page).click();
  await expect(page.getByText(/^No saved views yet/)).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`S59-05 Views and the save dialog have no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("./#/projects/MBW/list");
    await filterUrgent(page);
    await saveView(page, "Urgent now");
    // Audited once the menu, dialog and notices have finished fading in: halfway through, their
    // colours are part transparent and fail contrast checks they pass when shown.
    const audit = async () =>
      (await page.evaluate(() =>
        Promise.all(document.getAnimations().map((animation) => animation.finished)),
      ),
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);

    await viewsButton(page).click();
    await expect(page.getByRole("menuitem", { name: "Urgent now", exact: true })).toBeVisible();
    expect(await audit()).toEqual([]);
    await page.getByRole("menuitem", { name: "Save view…" }).click();
    await expect(page.getByRole("dialog", { name: "Save view" })).toBeVisible();
    expect(await audit()).toEqual([]);
  });
}

test("S59-05 Views fits a 320 px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./#/projects/MBW/list");
  await expect(viewsButton(page)).toBeVisible();
  await viewsButton(page).click();
  await expect(page.getByRole("menuitem", { name: "Save view…" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
