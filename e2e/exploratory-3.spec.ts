import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Exploratory round 3 (docs/TEST-PLAN.md S46-01): first steps in a new project. */

const main = (page: Page) => page.getByRole("main");

test("S46-01 a new project's board says it has no tasks and offers the first", async ({ page }) => {
  await page.goto("./");
  await main(page).getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Garden club newsletter");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.goto("./#/projects/GCN/board");

  const empty = main(page).getByText("No tasks yet");
  await expect(empty).toBeVisible();
  // The columns are still there, below it.
  await expect(main(page).getByRole("heading", { name: /^Backlog/ })).toBeVisible();
  await main(page).getByRole("button", { name: "New task" }).last().click();
  const input = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await expect(input).toBeFocused();
  await input.fill("Collect member stories");
  await input.press("Enter");
  await expect(main(page).getByRole("link", { name: /Collect member stories/ })).toBeVisible();
  await expect(empty).toHaveCount(0);

  // With a filter that matches nothing, it is the filter that empties the board, not the project.
  await page.goto("./#/projects/GCN/board?q=nothing-like-this");
  await expect(main(page).getByText("No tasks yet")).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`S46-01 the empty board has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
    await page.goto("./");
    await main(page).getByRole("button", { name: "New project" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New project" });
    await dialog.getByLabel("Project name").fill("Empty check");
    await dialog.getByRole("button", { name: "Create project" }).click();
    await page.goto("./#/projects/EC/board");
    await expect(main(page).getByText("No tasks yet")).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test.describe("S47-01 when this browser cannot keep the demo", () => {
  test("blocked storage: the notice says changes last until the page is closed", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage is disabled", "SecurityError");
        },
      });
    });
    await page.goto("./");
    await expect(page.getByText(/this browser is not saving it/)).toBeVisible();
    await expect(page.getByText("Demo: everything you create stays in this browser.")).toHaveCount(
      0,
    );
  });

  test("a save that fails later switches the notice", async ({ page }) => {
    await page.goto("./");
    await expect(
      page.getByText("Demo: everything you create stays in this browser."),
    ).toBeVisible();
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Quota exceeded", "QuotaExceededError");
      };
    });
    await main(page).getByRole("button", { name: "New project" }).first().click();
    const dialog = page.getByRole("dialog", { name: "New project" });
    await dialog.getByLabel("Project name").fill("Too much");
    await dialog.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByText(/this browser is not saving it/)).toBeVisible();
  });
});

test("S47-02 the demo and the landing page load without uncaught errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of [
    "../",
    "../install/",
    "./",
    "./#/projects/MBW/board",
    "./#/projects/MBW/list?task=MBW-1",
    "./#/projects/MBW/settings",
    "./#/settings",
    "./#/no/such/page",
  ]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});
