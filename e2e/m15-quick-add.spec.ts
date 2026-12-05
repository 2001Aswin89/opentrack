import { expect, test, type Page } from "@playwright/test";

/** M1.5 step 4: quick-add shortcuts (docs/TEST-PLAN.md, S12-05 and S12-06). */

const field = (page: Page) => page.getByRole("textbox", { name: "Add a task to Backlog" }).first();

async function openQuickAdd(page: Page) {
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("button", { name: "Add a task to Backlog" }).click();
  await expect(field(page)).toBeFocused();
}

test("S12-05 shortcuts are previewed while typing and set the new task's fields", async ({
  page,
}) => {
  await openQuickAdd(page);
  await field(page).fill("Print the menus !high ^tomorrow #design @me");
  const note = page.getByText(/^Priority High · due .+ · labels Design · assigned to you$/);
  await expect(note).toBeVisible();
  // The note describes the field for screen readers.
  const noteId = await note.getAttribute("id");
  await expect(field(page)).toHaveAttribute("aria-describedby", noteId ?? "");

  await field(page).press("Enter");
  await expect(field(page)).toHaveValue("");
  await expect(note).toBeHidden();
  const link = page.getByRole("link", { name: "Print the menus", exact: true });
  await expect(link).toBeVisible();

  await link.click();
  const task = page.getByRole("complementary", { name: /^Task MBW-/ });
  await expect(task.getByLabel("Task title")).toHaveValue("Print the menus");
  await expect(task.getByRole("button", { name: /^Priority/ })).toContainText("High");
  await expect(task.getByRole("button", { name: /^Assignee/ })).toContainText("Me");
  await expect(task.getByRole("button", { name: /^Labels:/ })).toContainText("Design");
  // Shown as dates are elsewhere, in the page's locale (S20-08).
  const tomorrow = await page.evaluate(() => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  });
  await expect(task.getByRole("button", { name: `Due date: Due soon, ${tomorrow}` })).toBeVisible();
});

test("S12-06 text made only of shortcuts asks for a title and creates nothing", async ({
  page,
}) => {
  await openQuickAdd(page);
  const backlog = page.getByRole("main").getByRole("region", { name: /^Backlog, / });
  const before = await backlog.locator('[role="row"]:has([role="cell"])').count();
  await field(page).fill("!high ^today");
  await field(page).press("Enter");
  await expect(page.getByText("Type a title as well.")).toBeVisible();
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await expect(field(page)).toHaveValue("!high ^today");
  await expect(backlog.locator('[role="row"]:has([role="cell"])')).toHaveCount(before);

  // Typing again clears the message; a real title then creates the task.
  await field(page).fill("Call the printer !high ^today");
  await expect(page.getByText("Type a title as well.")).toBeHidden();
  await field(page).press("Enter");
  await expect(page.getByRole("link", { name: "Call the printer", exact: true })).toBeVisible();
});
