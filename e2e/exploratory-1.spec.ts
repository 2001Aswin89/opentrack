import { expect, test, type Page } from "@playwright/test";

/** Exploratory round 1 (docs/TEST-PLAN.md S44-01, S44-02): findings from trying the demo by hand. */

const main = (page: Page) => page.getByRole("main");
const group = (page: Page, status: string) =>
  main(page).getByRole("region", { name: new RegExp(`^${status}\\b`) });

async function open(page: Page, view: "list" | "board") {
  await page.goto(`./#/projects/MBW/${view}`);
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
}

for (const view of ["list", "board"] as const) {
  test(`S44-01 Escape in quick add on the ${view} returns focus to the add button`, async ({
    page,
  }) => {
    await open(page, view);
    const add = main(page).getByRole("button", { name: "Add a task to To do" });
    await add.click();
    const input = page.getByRole("textbox", { name: "Add a task to To do" }).first();
    await expect(input).toBeFocused();
    await input.press("Escape");
    await expect(input).toHaveCount(0);
    await expect(add).toBeFocused();
  });
}

test("S44-01 Escape after c returns focus to the first group's add button", async ({ page }) => {
  await open(page, "list");
  await main(page).getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("c");
  const input = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await expect(input).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(main(page).getByRole("button", { name: "Add a task to Backlog" })).toBeFocused();
});

test("S44-02 a weekday sets the due date, and the preview says so first", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-22T10:00:00"));
  await open(page, "list");
  await main(page).getByRole("button", { name: "Add a task to Backlog" }).click();
  const input = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await input.fill("Call the printer ^friday");
  // 2026-10-22 is a Thursday, so the coming Friday is the next day.
  await expect(main(page).getByText(/due Oct 23/)).toBeVisible();
  await input.press("Enter");
  const row = group(page, "Backlog").getByRole("row", { name: /Call the printer/ });
  await expect(row.getByRole("link", { name: "Call the printer" })).toBeVisible();
  await expect(row.getByRole("button", { name: /^Due date of .*Oct 23$/ })).toBeVisible();
});

test("S44-03 /projects shows the project list", async ({ page }) => {
  await page.goto("./#/projects");
  await expect(main(page).getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("S44-04 pages that do not exist name the tab after themselves", async ({ page }) => {
  await open(page, "board");
  await expect(page).toHaveTitle(/^Malabar Bakes website/);
  await page.goto("./#/no/such/page");
  await expect(main(page).getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(page).toHaveTitle("Page not found · OpenTrack demo");
  await page.goto("./#/projects/NOPE/board");
  await expect(
    main(page).getByRole("heading", { level: 1, name: "Project not found" }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Project not found · OpenTrack demo");
});

test("S44-05 a project that does not exist offers the way back", async ({ page }) => {
  await page.goto("./#/projects/NOPE/list");
  await main(page).getByRole("link", { name: "Go to projects" }).click();
  await expect(main(page).getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("S44-06 text fields stop at the shared limits, so a long name still creates the project", async ({
  page,
}) => {
  await page.goto("./");
  await main(page).getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  const name = dialog.getByLabel("Project name");
  await name.fill("A".repeat(120));
  await expect(name).toHaveValue("A".repeat(100));
  await expect(dialog.getByLabel("Description (optional)")).toHaveAttribute("maxlength", "5000");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(main(page).getByRole("heading", { level: 1, name: "A".repeat(100) })).toBeVisible();

  await page.goto("./#/projects/MBW/list?task=MBW-1");
  // The drawer is a panel beside the list, so its fields are found on the page.
  const drawer = page;
  await expect(drawer.getByLabel("Task title")).toHaveAttribute("maxlength", "500");
  await expect(drawer.getByLabel("Add a subtask")).toHaveAttribute("maxlength", "500");
  await expect(drawer.getByRole("textbox", { name: "Description" })).toHaveAttribute(
    "maxlength",
    "50000",
  );
  await page.keyboard.press("Escape");
  await main(page).getByRole("button", { name: "Add a task to Backlog" }).click();
  await expect(
    page.getByRole("textbox", { name: "Add a task to Backlog" }).first(),
  ).toHaveAttribute("maxlength", "500");
});

test("S44-07 letters typed while the palette loads are kept", async ({ page }) => {
  await open(page, "list");
  await page.waitForLoadState("networkidle");
  // Slow every script from here on, so the palette's code arrives after the typing.
  await page.route("**/_next/static/chunks/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("asha");
  const input = page.getByRole("combobox", { name: /search/i });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("asha");
  await expect(page.getByRole("option", { name: /Asha Textiles logo/ })).toBeVisible();
  await expect(page.getByRole("option", { name: /Malabar Bakes website/ })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeHidden();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(input).toHaveValue("");
});

test("S44-08 the browser's Back button closes the palette", async ({ page }) => {
  await open(page, "list");
  await main(page).getByRole("link", { name: "Board" }).click();
  await expect(page).toHaveURL(/\/board$/);
  await page.keyboard.press("ControlOrMeta+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  await expect(palette).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/list$/);
  await expect(palette).toBeHidden();
  // And it opens again as usual.
  await page.keyboard.press("ControlOrMeta+k");
  await expect(palette).toBeVisible();
});

test("S44-02 the shortcuts list names the due date forms", async ({ page }) => {
  await open(page, "list");
  await main(page).getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("?");
  await expect(page.getByText(/a weekday such as \^fri/)).toBeVisible();
});
