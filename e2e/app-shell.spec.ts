import { expect, test } from "@playwright/test";

/** M1 step 3: navigation shell, templates, project settings and demo reset. */

test("S3-01 the sidebar lists projects and can be hidden, and remembers it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: /Malabar Bakes website/ }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Malabar Bakes website" }),
  ).toBeVisible();
  await expect(nav.getByRole("link", { name: /Malabar Bakes website/ })).toHaveAttribute(
    "aria-current",
    "page",
  );

  await page.getByRole("button", { name: "Hide sidebar" }).click();
  await expect(nav).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: "Show sidebar" })).toBeVisible();
  await expect(nav).toBeHidden();
  await page.getByRole("button", { name: "Show sidebar" }).click();
  await expect(nav).toBeVisible();
});

test("S3-02 on a phone the menu opens as a panel and closes after choosing a page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("./");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Main" });
  await menu.getByRole("link", { name: "Settings" }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("S3-04 breadcrumbs show where you are and lead back", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./#/projects/MBW/settings");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(crumbs.getByRole("listitem")).toHaveText([
    "All projects",
    "Malabar Bakes website",
    "Project settings",
  ]);
  await crumbs.getByRole("link", { name: "Malabar Bakes website" }).click();
  await expect(page).toHaveURL(/#\/projects\/MBW$/);
});

test("S3-09 a project can start from the client template", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Start from a template" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Start from a template" });
  await expect(dialog.getByLabel("Project name")).toHaveValue("Client project");
  await dialog.getByLabel("Project name").fill("Website for Asha");
  await dialog.getByRole("button", { name: "Create project" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Website for Asha" })).toBeVisible();
  const board = page.getByRole("region", { name: "Board" });
  await expect(board.getByRole("region", { name: /^Waiting on client, 1$/ })).toBeVisible();
  await expect(board.getByText("Send the proposal")).toBeVisible();
});

test("S3-12 S3-14 S3-15 project details can be edited, and archiving makes a project read-only", async ({
  page,
}) => {
  await page.goto("./#/projects/GST/settings");
  await expect(page.getByLabel("Key")).toHaveValue("GST");
  await page.getByLabel("Project name").fill("GST returns");
  await page.locator("label").filter({ hasText: "Green" }).click();
  await expect(page.getByRole("radio", { name: "Green" })).toBeChecked();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator("li").filter({ hasText: "Changes saved." })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Breadcrumb" }).getByText("GST returns"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Archive project…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /GST returns/ })).toBeHidden();

  await main.getByRole("button", { name: "Archived" }).click();
  await main.getByRole("link", { name: /GST returns/ }).click();
  await expect(page.getByText("This project is archived")).toBeVisible();
  await page.getByRole("button", { name: "Restore project" }).click();
  await expect(page.getByText("This project is archived")).toBeHidden();
});

test("S3-17 the user menu changes the theme", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Account and theme" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("S3-18 resetting the demo brings back the sample projects", async ({ page }) => {
  await page.goto("./#/settings");
  await page.getByRole("button", { name: "Reset demo data…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reset demo data" }).click();
  await expect(page.locator("li").filter({ hasText: "Demo data reset." })).toBeVisible();

  await page.goto("./#/projects/MBW/settings");
  await page.getByLabel("Project name").fill("Renamed");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.goto("./#/settings");
  await page.getByRole("button", { name: "Reset demo data…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reset demo data" }).click();
  await page.goto("./");
  await expect(
    page.getByRole("main").getByRole("link", { name: /Malabar Bakes website/ }),
  ).toBeVisible();
});
