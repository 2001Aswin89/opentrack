import { expect, test } from "@playwright/test";

/** Quick add keeps the next title typed while a task is saving (docs/TEST-PLAN.md S60-01). */

test("S60-01 the next title typed while the first task saves is kept, in a new project", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Fast typing");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "List", exact: true }).click();
  await expect(page.getByText("No tasks yet")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "New task" }).click();

  const quickAdd = page.getByRole("textbox", { name: "Add a task to Backlog" }).first();
  await quickAdd.fill("Draft the proposal");
  await quickAdd.press("Enter");
  // Straight away, without waiting for the first task to appear.
  await page.keyboard.type("Send the invoice");

  const table = page.getByRole("table");
  await expect(table.getByRole("link", { name: "Draft the proposal" })).toBeVisible();
  await expect(quickAdd).toHaveValue("Send the invoice");
  await expect(quickAdd).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("link", { name: "Send the invoice" })).toBeVisible();
  await expect(quickAdd).toHaveValue("");
});
