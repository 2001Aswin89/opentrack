import { expect, test } from "@playwright/test";

/**
 * The M1 step-1 spike (docs/LLD-frontend.md 2.1): routes created in the browser must survive a
 * refresh and work as deep links on a plain static host.
 */

test("a project created in the browser survives refresh and deep links", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByLabel("Project name").fill("Website refresh for Malabar Bakes");
  await page.getByRole("button", { name: "Create project" }).click();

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

test("project links are real links that work in a new tab", async ({ page, context }) => {
  await page.goto("/");
  await page.getByLabel("Project name").fill("Invoices");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "All projects" }).click();

  const link = page.getByRole("link", { name: /Invoices/ });
  await expect(link).toHaveAttribute("href", "#/projects/INV/board");

  const [newTab] = await Promise.all([
    context.waitForEvent("page"),
    link.click({ modifiers: ["ControlOrMeta"] }),
  ]);
  await expect(newTab.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();
});

test("unknown projects and pages show helpful messages", async ({ page }) => {
  await page.goto("/#/projects/NOPE/board");
  await expect(page.getByRole("heading", { name: "Project not found" })).toBeVisible();

  await page.goto("/#/does-not-exist");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to projects" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("a duplicate key shows an inline error", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Project name").fill("Website");
  await page.getByLabel("Key (optional)").fill("web");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "All projects" }).click();

  await page.getByLabel("Project name").fill("Another website");
  await page.getByLabel("Key (optional)").fill("WEB");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("That key is already used by another project.")).toBeVisible();
});
