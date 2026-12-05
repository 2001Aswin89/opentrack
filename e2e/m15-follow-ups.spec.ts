import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** M1.5 step 9: follow-ups from steps 7 and 8 (docs/TEST-PLAN.md, S17-01 to S17-03). */

const PHONE = { width: 375, height: 812 };
const search = (page: Page) => page.getByRole("search", { name: "Filter tasks" });
const filtersButton = (page: Page) => search(page).getByRole("button", { name: /^Filters/ });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Filters" });

async function openPhoneList(page: Page, theme: "light" | "dark" = "light") {
  await page.setViewportSize(PHONE);
  await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
  await page.goto("./#/projects/MBW/list");
  await expect(page.getByRole("link", { name: "Design the home page" })).toBeVisible();
}

test("S17-01 on a phone the filters and view options are in one sheet", async ({ page }) => {
  await openPhoneList(page);
  // One row: the search field and the Filters button; the separate menus are not shown.
  await expect(search(page).getByRole("searchbox", { name: "Search tasks" })).toBeVisible();
  await expect(filtersButton(page)).toHaveAccessibleName("Filters");
  await expect(search(page).getByRole("button", { name: "Status", exact: true })).toBeHidden();
  await expect(page.getByRole("button", { name: /^Group by:/ })).toBeHidden();

  await filtersButton(page).click();
  await sheet(page).getByRole("button", { name: "Status", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Backlog" }).click();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/status=/);
  await expect(page.getByRole("link", { name: "Design the home page" })).toHaveCount(0);
  // The Status menu has finished closing: as it closes it gives focus back to its button, which
  // would close a menu opened before then (seen on a busy machine).
  await expect(page.getByRole("menu")).toHaveCount(0);

  await sheet(page)
    .getByRole("button", { name: /^Group by:/ })
    .click();
  await page.getByRole("menuitemradio", { name: "Priority" }).click();
  await expect(page).toHaveURL(/group=priority/);

  // Clear filters is in the sheet while a filter is on.
  await expect(sheet(page).getByRole("button", { name: "Clear filters" })).toBeVisible();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(filtersButton(page)).toHaveAccessibleName("Filters, 1 filter on");
});

test("S17-02 the sheet closes with Escape or its close button and focus goes back", async ({
  page,
}) => {
  await openPhoneList(page);
  await filtersButton(page).click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(filtersButton(page)).toBeFocused();

  await filtersButton(page).click();
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(filtersButton(page)).toBeFocused();
});

for (const theme of ["light", "dark"] as const) {
  test(`S17-02 the filter sheet has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await openPhoneList(page, theme);
    await filtersButton(page).click();
    await expect(sheet(page).getByRole("button", { name: "Status", exact: true })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .include('[role="dialog"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("S17-02 on wider screens the filter bar is unchanged", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  for (const name of ["Status", "Priority", "Labels", "Due date"]) {
    await expect(search(page).getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(filtersButton(page)).toBeHidden();
  await expect(page.getByRole("button", { name: /^Group by:/ })).toBeVisible();
});

test("S17-03 the command palette's code loads the first time it opens", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script") scripts.push(response.url());
  });
  await page.goto("./#/projects/MBW/list");
  await expect(page.getByRole("link", { name: "Design the home page" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  const before = scripts.length;

  await page.keyboard.press("ControlOrMeta+k");
  const input = page.getByRole("combobox", { name: /search/i });
  await expect(input).toBeFocused();
  expect(scripts.length).toBeGreaterThan(before);
});
