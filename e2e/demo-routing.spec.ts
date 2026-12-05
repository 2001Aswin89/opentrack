import { expect, test, type Page } from "@playwright/test";

/**
 * The M1 step-1 spike (docs/LLD-frontend.md 2.1): routes created in the browser must survive a
 * refresh and work as deep links on a plain static host.
 */

async function createProject(page: Page, name: string, key?: string) {
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill(name);
  if (key) await dialog.getByLabel("Key (optional)").fill(key);
  await dialog.getByRole("button", { name: "Create project" }).click();
}

const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" });

test("S1-01 S1-02 a project created in the browser survives refresh and deep links", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await createProject(page, "Website refresh for Malabar Bakes");

  await expect(page).toHaveURL(/#\/projects\/WRFM\/board$/);
  const heading = page.getByRole("heading", {
    level: 1,
    name: "Website refresh for Malabar Bakes",
  });
  await expect(heading).toBeVisible();

  await page.reload();
  await expect(heading).toBeVisible();
  await expect(page.getByRole("link", { name: "Board" })).toHaveAttribute("aria-current", "page");

  const deepLink = await context.newPage();
  await deepLink.goto("/#/projects/WRFM/list");
  await expect(
    deepLink.getByRole("heading", { level: 1, name: "Website refresh for Malabar Bakes" }),
  ).toBeVisible();
  await expect(deepLink.getByRole("link", { name: "List" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("S1-03 project links are real links that work in a new tab", async ({ page, context }) => {
  await page.goto("/");
  await createProject(page, "Invoices");
  await mainNav(page).getByRole("link", { name: "All projects" }).click();

  const link = page.getByRole("main").getByRole("link", { name: /Invoices/ });
  await expect(link).toHaveAttribute("href", "#/projects/INV/board");

  const [newTab] = await Promise.all([
    context.waitForEvent("page"),
    link.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(newTab.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();
});

test("S1-04 unknown projects and pages show helpful messages", async ({ page }) => {
  await page.goto("/#/projects/NOPE/board");
  await expect(page.getByRole("heading", { name: "Project not found" })).toBeVisible();

  await page.goto("/#/does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to projects" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("S1-06 a duplicate key shows an inline error", async ({ page }) => {
  await page.goto("/");
  await createProject(page, "Website", "web");
  await mainNav(page).getByRole("link", { name: "All projects" }).click();

  await createProject(page, "Another website", "WEB");
  await expect(page.getByText("That key is already used by another project.")).toBeVisible();
});
