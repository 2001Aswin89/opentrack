import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Upcoming: what is due across every project (docs/TEST-PLAN.md S50-04, S50-05). */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, name: string | RegExp) => main(page).getByRole("region", { name });

test("S50-04 the sidebar opens Upcoming, grouped by when tasks are due", async ({ page }) => {
  await page.goto("./");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Upcoming" })
    .click();
  await expect(page).toHaveURL(/#\/upcoming$/);
  await expect(main(page).getByRole("heading", { level: 1, name: "Upcoming" })).toBeVisible();
  await expect(page).toHaveTitle("Upcoming · OpenTrack demo");

  // The samples are due relative to the day they were made: one task yesterday, one today.
  const overdue = group(page, /^Overdue/);
  await expect(overdue.getByRole("link", { name: "Set up the domain and hosting" })).toBeVisible();
  await expect(overdue.getByText("Malabar Bakes website")).toBeVisible();
  await expect(
    group(page, /^Today/).getByRole("link", { name: "Review call with Asha" }),
  ).toBeVisible();
  await expect(group(page, /^Next 7 days/)).toBeVisible();
  // Something due in 20 days is not listed.
  await expect(main(page).getByRole("link", { name: "Onam special banner" })).toHaveCount(0);

  // A task opens in its own project's list.
  await overdue.getByRole("link", { name: "Set up the domain and hosting" }).click();
  await expect(page).toHaveURL(/#\/projects\/MBW\/list\?task=MBW-5$/);
  await expect(page.getByLabel("Task title")).toHaveValue("Set up the domain and hosting");
});

test("S50-04 Upcoming is in the command palette", async ({ page }) => {
  await page.goto("./");
  await expect(main(page).getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: /search/i }).fill("upcoming");
  await page.getByRole("option", { name: "Upcoming" }).click();
  await expect(main(page).getByRole("heading", { level: 1, name: "Upcoming" })).toBeVisible();
});

test("S50-04 with nothing due, Upcoming says so", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "opentrack.demo.v1",
      JSON.stringify({
        schemaVersion: 3,
        projects: [],
        statuses: [],
        tasks: [],
        labels: [],
        activity: [],
        comments: [],
      }),
    );
  });
  await page.goto("./#/upcoming");
  await expect(main(page).getByText("Nothing due in the next 7 days")).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`S50-05 Upcoming has no WCAG 2.1 AA violations (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("opentrack.theme", value), theme);
    await page.goto("./#/upcoming");
    await expect(group(page, /^Overdue/)).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("S50-05 Upcoming has no sideways scroll on a phone, and titles are not cut", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("./#/upcoming");
  await expect(group(page, /^Overdue/)).toBeVisible();
  // Each title has a line of its own on a phone, so none is cut short.
  const cut = await main(page)
    .getByRole("listitem")
    .getByRole("link")
    .evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth + 1).length);
  expect(cut).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("S51-01 ticking a task marks it done, and Undo brings it back", async ({ page }) => {
  await page.goto("./#/upcoming");
  const overdue = group(page, /^Overdue/);
  const box = overdue.getByRole("checkbox", { name: /^Mark MBW-5 done/ });
  // A click, not check(): the row leaves as soon as the task is done.
  await box.click();
  await expect(page.getByText("MBW-5 marked done.").first()).toBeVisible();
  await expect(main(page).getByRole("link", { name: "Set up the domain and hosting" })).toHaveCount(
    0,
  );

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("MBW-5 is open again.").first()).toBeVisible();
  await expect(overdue.getByRole("link", { name: "Set up the domain and hosting" })).toBeVisible();
  // Back in the status it had.
  await page.goto("./#/projects/MBW/list");
  await expect(
    group(page, /^To do/).getByRole("link", { name: "Set up the domain and hosting" }),
  ).toBeVisible();
});

test("S51-02 the sidebar shows how many tasks are overdue", async ({ page }) => {
  await page.goto("./");
  const nav = page.getByRole("navigation", { name: "Main" });
  // The samples have one overdue task.
  await expect(nav.getByRole("link", { name: /^Upcoming\W*1 overdue$/ })).toBeVisible();
  await nav.getByRole("link", { name: /^Upcoming/ }).click();
  await group(page, /^Overdue/)
    .getByRole("checkbox", { name: /^Mark MBW-5 done/ })
    .click();
  await expect(nav.getByRole("link", { name: "Upcoming", exact: true })).toBeVisible();
});

test("S55-02 Upcoming can look 30 days ahead, and the address keeps the choice", async ({
  page,
}) => {
  await page.goto("./#/upcoming");
  const range = main(page).getByRole("group", { name: "How far ahead" });
  await expect(range.getByRole("button", { name: "7 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Due in 20 days: outside the week, inside the month.
  await expect(main(page).getByRole("link", { name: "Onam special banner" })).toHaveCount(0);

  await range.getByRole("button", { name: "30 days" }).click();
  await expect(page).toHaveURL(/#\/upcoming\?days=30$/);
  await expect(
    group(page, /^Next 30 days/).getByRole("link", { name: "Onam special banner" }),
  ).toBeVisible();

  await page.reload();
  await expect(range.getByRole("button", { name: "30 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(main(page).getByRole("link", { name: "Onam special banner" })).toBeVisible();

  // Back to the default leaves a clean address; an odd value falls back to 7.
  await range.getByRole("button", { name: "7 days" }).click();
  await expect(page).toHaveURL(/#\/upcoming$/);
  await page.goto("./#/upcoming?days=999");
  await expect(range.getByRole("button", { name: "7 days" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("S55-03 u goes to Upcoming, but not while typing", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const search = main(page).getByRole("searchbox", { name: "Search tasks" });
  await search.fill("u");
  await expect(page).toHaveURL(/#\/projects\/MBW\/list/);
  await search.blur();
  await page.keyboard.press("u");
  await expect(page).toHaveURL(/#\/upcoming$/);
  await expect(main(page).getByRole("heading", { level: 1, name: "Upcoming" })).toBeVisible();

  await page.keyboard.press("?");
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(sheet.getByText("Go to Upcoming")).toBeVisible();
});
