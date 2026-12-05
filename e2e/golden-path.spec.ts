import { expect, test } from "@playwright/test";

/**
 * The golden path, run in Chromium, Firefox and WebKit (S7-09, playwright.config.ts): create a
 * project, add and edit a task, move it on the board, and find everything again after a reload.
 */

test("S7-09 golden path: project, task, drawer, board and reload", async ({ page }) => {
  // A long journey, and Firefox and WebKit are slower when many tests run alongside.
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  // A browser engine's first start can be slow when other tests run alongside it.
  await expect(page.getByRole("link", { name: /Malabar Bakes website/ }).first()).toBeVisible({
    timeout: 20_000,
  });

  // Create a project.
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Golden path");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Golden path" })).toBeVisible();

  // Add two tasks from the (empty) list.
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page.getByText("No tasks yet")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "New task" }).click();
  const quickAdd = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await quickAdd.fill("Draft the proposal");
  await quickAdd.press("Enter");
  const table = page.getByRole("table");
  // The first task turns the empty list into the list proper, with its own quick add field.
  await expect(table.getByRole("link", { name: "Draft the proposal" })).toBeVisible();
  await quickAdd.fill("Send the invoice");
  await quickAdd.press("Enter");
  await expect(table.getByRole("link", { name: "Send the invoice" })).toBeVisible();

  // Edit one in the drawer.
  await table.getByRole("link", { name: "Draft the proposal" }).click();
  const title = page.getByLabel("Task title");
  await expect(title).toHaveValue("Draft the proposal");
  await title.fill("Draft the client proposal");
  await title.press("Tab");
  await page
    .getByRole("button", { name: /^Priority/ })
    .last()
    .click();
  await page.getByRole("menuitemradio", { name: "High" }).click();
  await page.getByRole("button", { name: "Close task" }).click();
  await expect(table.getByRole("link", { name: "Draft the client proposal" })).toBeVisible();

  // Search narrows the list.
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("invoice");
  await expect(table.getByRole("link")).toHaveText(["Send the invoice"]);
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("");

  // Move a card to Done on the board.
  await page.getByRole("link", { name: "Board", exact: true }).click();
  const board = page.getByRole("region", { name: "Board" });
  const done = board.getByRole("region", { name: /^Done\b/ });
  await page.getByRole("button", { name: "More actions for GP-2", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Done" }).click();
  await expect(done.getByRole("link", { name: /^GP-2, Send the invoice/ })).toBeVisible();

  // Everything is still there after a reload, and the theme can change.
  await page.reload();
  await expect(done.getByRole("link", { name: /^GP-2,/ })).toBeVisible();
  await expect(
    board
      .getByRole("region", { name: /^Backlog\b/ })
      .getByRole("link", { name: /^GP-1, Draft the client proposal/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Account and theme" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});
