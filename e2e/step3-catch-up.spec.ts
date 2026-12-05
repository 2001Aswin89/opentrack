import { expect, test, type Page } from "@playwright/test";

/** Step 3 scenarios added by the test catch-up (docs/TEST-PLAN.md section 6). */

const main = (page: Page) => page.getByRole("main");

test("S3-03 Escape closes the phone menu and returns focus to the menu button", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("./");
  const button = page.getByRole("button", { name: "Open menu" });
  await button.click();
  const menu = page.getByRole("dialog", { name: "Main" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
});

test("S3-05 the skip link moves keyboard focus to the main content", async ({ page }) => {
  await page.goto("./");
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("button", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(main(page)).toBeFocused();
});

test("S3-06 icon-only buttons have a name and show it as a tooltip on keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  await expect(main(page).getByRole("heading", { level: 1 })).toBeVisible();
  for (const name of ["Hide sidebar", "Account and theme"]) {
    await page.getByRole("button", { name }).focus();
    await expect(page.getByRole("tooltip", { name })).toBeVisible();
  }
});

test("S3-07 a new project keeps its colour and description", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Invoices");
  await dialog.locator("label").filter({ hasText: "Teal" }).click();
  await dialog.getByLabel("Description (optional)").fill("Monthly invoices for Asha Textiles.");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();

  await page.getByRole("link", { name: "Project settings" }).click();
  await expect(page.getByRole("radio", { name: "Teal" })).toBeChecked();
  await expect(page.getByLabel("Description (optional)")).toHaveValue(
    "Monthly invoices for Asha Textiles.",
  );
});

test("S3-08 cancelling New project closes it and the next one starts empty", async ({ page }) => {
  await page.goto("./");
  const open = page.getByRole("button", { name: "New project" }).first();
  await open.click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Half-typed name");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await open.click();
  await expect(dialog.getByLabel("Project name")).toHaveValue("");
  await expect(main(page).getByRole("link", { name: /Half-typed name/ })).toHaveCount(0);
});

test("S3-10 the personal template creates its tasks in the default statuses", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Start from a template" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Start from a template" });
  await dialog.locator("label").filter({ hasText: "Personal to-dos" }).click();
  await expect(dialog.getByLabel("Project name")).toHaveValue("Personal to-dos");
  await dialog.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Personal to-dos" })).toBeVisible();
  const board = page.getByRole("region", { name: "Board" });
  await expect(board.getByRole("region", { name: /^To do, 2$/ })).toContainText("Plan the week");
  await expect(board.getByRole("region", { name: /^Backlog, 2$/ })).toContainText(
    "Back up the laptop",
  );
  await expect(board.getByRole("region", { name: /^Waiting on client/ })).toHaveCount(0);
});

test("S3-11 the projects page shows open and total task counts", async ({ page }) => {
  await page.goto("./");
  await expect(main(page).getByRole("link", { name: /Malabar Bakes website/ })).toContainText(
    "6 open, 8 total",
  );
  await expect(main(page).getByRole("link", { name: /Quarterly GST filing/ })).toContainText(
    "5 open, 6 total",
  );
});

test("S3-13 an edit started before another tab's save is reported, and kept", async ({
  page,
  context,
}) => {
  await page.goto("./#/projects/ATL/settings");
  const other = await context.newPage();
  await other.goto("./#/projects/ATL/settings");

  // This tab starts editing; the other tab saves a new name first.
  await page.getByLabel("Description (optional)").fill("My unsaved notes");
  await other.getByLabel("Project name").fill("Asha Textiles brand kit");
  await other.getByRole("button", { name: "Save changes" }).click();
  await expect(other.locator("li").filter({ hasText: "Changes saved." })).toBeVisible();

  // Untouched fields follow the other tab; the edited one keeps what was typed.
  await expect(page.getByLabel("Project name")).toHaveValue("Asha Textiles brand kit");
  await expect(page.getByLabel("Description (optional)")).toHaveValue("My unsaved notes");

  await page.getByRole("button", { name: "Save changes" }).click();
  const alert = main(page).getByRole("alert");
  await expect(alert).toContainText("changed in another tab or window");
  await expect(page.getByLabel("Description (optional)")).toHaveValue("My unsaved notes");

  await alert.getByRole("button", { name: "Discard my changes" }).click();
  await expect(page.getByLabel("Description (optional)")).toHaveValue(
    "Logo options and a small brand kit for a handloom shop in Kannur.",
  );
  await expect(alert).toBeHidden();
});

test.describe("with no projects", () => {
  test.beforeEach(async ({ page }) => {
    // Saved demo data with nothing in it: the sample projects are not added on top.
    await page.addInitScript(() =>
      localStorage.setItem(
        "plotstead.demo.v1",
        JSON.stringify({
          schemaVersion: 2,
          projects: [],
          statuses: [],
          tasks: [],
          labels: [],
          activity: [],
        }),
      ),
    );
  });

  test("S3-16 the empty states explain the space and offer the way forward", async ({ page }) => {
    await page.goto("./");
    await expect(main(page).getByText("No projects yet")).toBeVisible();
    // Both ways to start: in the header and again in the empty state.
    await expect(main(page).getByRole("button", { name: "New project" })).toHaveCount(2);
    await expect(main(page).getByRole("button", { name: "Start from a template" })).toHaveCount(2);
    await expect(
      page.getByRole("navigation", { name: "Main" }).getByText("No projects yet"),
    ).toBeVisible();

    await main(page).getByRole("button", { name: "Archived" }).click();
    await expect(main(page).getByText("No archived projects")).toBeVisible();
  });
});
