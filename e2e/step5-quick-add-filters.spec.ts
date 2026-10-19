import { expect, test, type Page } from "@playwright/test";

/** M1 step 5: quick add, filters, search and shortcuts (docs/TEST-PLAN.md, S5-01 to S5-17, L-13). */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, status: string) =>
  main(page).getByRole("region", { name: new RegExp(`^${status}\\b`) });
const titles = (page: Page) => main(page).getByRole("table").getByRole("link");
const filters = (page: Page) => page.getByRole("search", { name: "Filter tasks" });

async function openList(page: Page, query = "") {
  await page.goto(`/#/projects/MBW/list${query}`);
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
}

async function pick(page: Page, filter: RegExp, option: string) {
  await filters(page).getByRole("button", { name: filter }).click();
  await page
    .getByRole("menuitemcheckbox", { name: option })
    .or(page.getByRole("menuitemradio", { name: option }))
    .click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
}

test("S5-01 quick add at the top of a group creates tasks there and stays ready", async ({
  page,
}) => {
  await openList(page);
  await page.getByRole("button", { name: "Add a task to To do" }).click();
  const input = page.getByRole("textbox", { name: "Add a task to To do" }).first();
  await expect(input).toBeFocused();
  await input.fill("Order new business cards");
  await input.press("Enter");
  await expect(
    group(page, "To do").getByRole("link", { name: "Order new business cards" }),
  ).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await input.fill("Print the menu cards");
  await input.press("Enter");
  await expect(
    group(page, "To do").getByRole("link", { name: "Print the menu cards" }),
  ).toBeVisible();
});

test("S5-02 Escape cancels quick add and an empty title creates nothing", async ({ page }) => {
  await openList(page);
  await page.getByRole("button", { name: "Add a task to Backlog" }).click();
  const input = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await input.press("Enter");
  await input.fill("   ");
  await input.press("Enter");
  await input.fill("Never mind");
  await input.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(group(page, "Backlog").getByRole("link")).toHaveCount(2);
});

test("S5-04 c opens quick add in the first group", async ({ page }) => {
  await openList(page);
  await main(page).getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("c");
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" }).first()).toBeFocused();
});

test("S5-15 New task is in the top bar inside a project, and only there", async ({ page }) => {
  await page.goto("/");
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("button", { name: "New task" })).toHaveCount(0);
  await openList(page, "?collapsed=");
  await page.getByRole("button", { name: /^Backlog/ }).click();
  await page.getByRole("banner").getByRole("button", { name: "New task" }).click();
  // The first group opens again so the new task can be seen.
  await expect(page.getByRole("button", { name: /^Backlog/ })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" }).first()).toBeFocused();
});

test("S5-06 filters combine and live in the URL", async ({ page }) => {
  await openList(page);
  await pick(page, /^Priority/, "Urgent");
  await pick(page, /^Priority/, "High");
  await expect(titles(page)).toHaveText(["Set up the domain and hosting", "Design the home page"]);
  await pick(page, /^Labels/, "Design");
  await expect(titles(page)).toHaveText(["Design the home page"]);
  await expect(page).toHaveURL(/priority=4%2C3|priority=4,3/);
  await expect(page).toHaveURL(/label=/);
  await expect(filters(page).getByRole("button", { name: "Priority: 2 selected" })).toBeVisible();

  await page.getByRole("button", { name: "Clear filters" }).click();
  await pick(page, /^Due date/, "Overdue");
  await expect(titles(page)).toHaveText(["Set up the domain and hosting"]);
  await expect(page).toHaveURL(/due=overdue/);
});

test("S5-16 counts follow the filters, and a status filter shows only its groups", async ({
  page,
}) => {
  await openList(page);
  await pick(page, /^Priority/, "Urgent");
  await expect(page.getByRole("button", { name: /^To do/ })).toContainText("1");
  await expect(page.getByRole("button", { name: /^Backlog/ })).toContainText("0");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await pick(page, /^Status/, "Done");
  await expect(
    main(page).getByRole("region", { name: /^(Backlog|To do|In progress)\b/ }),
  ).toHaveCount(0);
  await expect(group(page, "Done").getByRole("link")).toHaveCount(2);
});

test("S5-07 a filtered link restores the filters; invalid values are ignored", async ({ page }) => {
  await openList(page, "?q=whatsapp&due=week");
  await expect(page.getByRole("searchbox", { name: "Search tasks" })).toHaveValue("whatsapp");
  await expect(
    page.getByRole("button", { name: "Due date: Due in the next 7 days" }),
  ).toBeVisible();
  await expect(titles(page)).toHaveText(["Add a WhatsApp order button"]);

  await openList(page, "?priority=9&due=someday&label=nope");
  await expect(page.getByRole("button", { name: "Clear filters" })).toHaveCount(0);
  await expect(titles(page)).toHaveCount(8);
});

test("S5-08 search matches titles and descriptions, ignoring case", async ({ page }) => {
  await openList(page);
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await search.fill("INSTAGRAM");
  await expect(titles(page)).toHaveText(["Design the home page"]);
  await search.fill("menu");
  await expect(titles(page)).toHaveText(["Collect the menu and prices"]);
  await expect(page).toHaveURL(/q=menu/);
});

test("S5-09 / focuses search; Escape clears it and leaves it", async ({ page }) => {
  await openList(page);
  await main(page).getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("/");
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await expect(search).toBeFocused();
  await page.keyboard.type("banner");
  await expect(titles(page)).toHaveText(["Onam special banner"]);
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
  await expect(search).not.toBeFocused();
  await expect(titles(page)).toHaveCount(8);
  await expect(page).not.toHaveURL(/q=/);
});

test("S5-10 shortcuts do nothing while typing in a field", async ({ page }) => {
  await openList(page, "?task=MBW-9");
  const description = page.getByLabel("Description");
  await description.fill("");
  await description.pressSequentially("c/c");
  await expect(description).toHaveValue("c/c");
  await expect(page.getByRole("textbox", { name: /^Add a task to/ })).toHaveCount(0);
});

test("S5-11 shortcuts can be turned off in settings", async ({ page }) => {
  await page.goto("/#/settings");
  await page.getByLabel("Use single-key shortcuts").uncheck();
  await openList(page);
  await main(page).getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("c");
  await page.keyboard.press("/");
  await expect(page.getByRole("textbox", { name: /^Add a task to/ }).first()).not.toBeVisible();
  await expect(page.getByRole("searchbox", { name: "Search tasks" })).not.toBeFocused();
  // Still reachable without shortcuts.
  await page.getByRole("banner").getByRole("button", { name: "New task" }).click();
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" }).first()).toBeFocused();
});

test("S5-12 filter changes do not fill the history", async ({ page }) => {
  await page.goto("/");
  await main(page)
    .getByRole("link", { name: /Malabar Bakes website/ })
    .click();
  await page.getByRole("link", { name: "List" }).click();
  await pick(page, /^Priority/, "Urgent");
  await pick(page, /^Priority/, "High");
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("domain");
  await expect(titles(page)).toHaveText(["Set up the domain and hosting"]);
  await page.goBack();
  await expect(page).toHaveURL(/#\/projects\/MBW\/board$/);
});

test("S5-13 no matches says so and offers to clear the filters", async ({ page }) => {
  await openList(page, "?q=zzzz");
  await expect(main(page).getByText("No tasks match")).toBeVisible();
  await main(page).getByRole("button", { name: "Clear filters" }).last().click();
  await expect(titles(page)).toHaveCount(8);
  await expect(page.getByRole("searchbox", { name: "Search tasks" })).toHaveValue("");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  test("S5-05 nothing takes focus by itself when the list opens", async ({ page }) => {
    await openList(page);
    const focused = await page.evaluate(() => document.activeElement?.tagName);
    expect(["BODY", "MAIN"]).toContain(focused);
  });

  test("S5-17 quick add is a bar at the bottom of the screen", async ({ page }) => {
    await openList(page);
    await expect(page.getByRole("banner").getByRole("button", { name: "New task" })).toBeHidden();
    const bar = page.getByRole("textbox", { name: "Add a task to Backlog" }).last();
    await expect(bar).toBeVisible();
    const box = await bar.boundingBox();
    expect(box && box.y + box.height).toBeGreaterThan(812 - 70);
    await bar.fill("Call the printer");
    await bar.press("Enter");
    await expect(
      group(page, "Backlog").getByRole("link", { name: "Call the printer" }),
    ).toBeVisible();
  });
});

test("L-13 changing a filter keeps the rows on screen until the new ones arrive", async ({
  page,
}) => {
  await page.goto("/?latency=1200#/projects/MBW/list");
  await expect(titles(page)).toHaveCount(8);
  await filters(page)
    .getByRole("button", { name: /^Priority/ })
    .click();
  await page.getByRole("menuitemcheckbox", { name: "Urgent" }).click();
  await page.keyboard.press("Escape");
  // While the new result loads, the old rows stay and no shimmer replaces them.
  await expect(titles(page)).toHaveCount(8);
  await expect(main(page).getByRole("status").filter({ hasText: "Loading tasks" })).toHaveCount(0);
  await expect(titles(page)).toHaveText(["Set up the domain and hosting"]);
});
