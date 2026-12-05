import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** M2.5 step 2: the statuses editor in project settings (docs/TEST-PLAN.md, S19-01 to S19-07). */

const section = (page: Page) => page.getByRole("region", { name: "Statuses" });
const nameField = (page: Page, name: string) =>
  section(page).getByRole("textbox", { name: `Name of status ${name}`, exact: true });
const row = (page: Page, name: string) =>
  section(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("textbox", { name: `Name of status ${name}`, exact: true }) });
const names = (page: Page) =>
  section(page)
    .getByRole("textbox", { name: /^Name of status / })
    .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
/** The board's column names in order, from their headings ("Backlog, 2" to screen readers). */
const columns = (page: Page) =>
  page
    .getByRole("region", { name: "Board" })
    .locator("h2 .sr-only")
    .evaluateAll((list) => list.map((label) => label.textContent?.replace(/, \d+$/, "") ?? ""));

async function openSettings(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
  await page.goto("./#/projects/MBW/settings");
  await expect(nameField(page, "Backlog")).toBeVisible();
}

async function menu(page: Page, status: string, item: string) {
  await row(page, status)
    .getByRole("button", { name: `More actions for ${status}` })
    .click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("S19-01 statuses are listed in board order and renamed in place", async ({ page }) => {
  await openSettings(page);
  expect(await names(page)).toEqual(["Backlog", "To do", "In progress", "Done"]);
  await expect(
    row(page, "In progress").getByRole("button", {
      name: /^Category of In progress: In progress$/,
    }),
  ).toBeVisible();

  const doing = nameField(page, "In progress");
  await doing.fill("Doing");
  await doing.press("Enter");
  await expect(nameField(page, "Doing")).toHaveValue("Doing");

  // Empty, or a name the project has: refused with a message; Escape restores.
  const field = nameField(page, "Doing");
  await field.fill("");
  await field.press("Enter");
  await expect(row(page, "Doing")).toContainText("Enter a name.");
  await field.fill("Done");
  await field.press("Tab");
  await expect(row(page, "Doing")).toContainText("A status with that name already exists");
  await field.press("Escape");
  await expect(field).toHaveValue("Doing");

  await page.goto("./#/projects/MBW/board");
  await expect(page.getByRole("heading", { name: "Doing" })).toBeVisible();
});

test("S19-02 a category change makes its tasks done or not done", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("main")).toContainText("6 open, 8 total");
  await openSettings(page);
  await row(page, "In progress")
    .getByRole("button", { name: /^Category of In progress/ })
    .click();
  await page.getByRole("menuitemradio", { name: "Done" }).click();
  await expect(
    row(page, "In progress").getByRole("button", { name: "Category of In progress: Done" }),
  ).toBeVisible();
  await page.goto("./");
  await expect(page.getByRole("main")).toContainText("5 open, 8 total");
});

test("S19-03 statuses reorder with the menu, the keyboard and by dragging", async ({ page }) => {
  await openSettings(page);
  await menu(page, "Backlog", "Move down");
  await expect.poll(() => names(page)).toEqual(["To do", "Backlog", "In progress", "Done"]);

  // Keyboard: Space picks the handle up, arrows move, Space drops.
  const handle = section(page).getByRole("button", { name: "Reorder Done" });
  await handle.focus();
  // Each step waits for what a screen reader hears, as the drag starts and moves asynchronously.
  await page.keyboard.press("Space");
  await expect(page.getByText("Picked up Done, position 4 of 4.")).toBeAttached();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByText("Done is at position 3 of 4.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText("Moved Done to position 3 of 4.")).toBeAttached();
  await expect.poll(() => names(page)).toEqual(["To do", "Backlog", "Done", "In progress"]);

  // Mouse: drag "To do" below "Backlog".
  const from = await section(page).getByRole("button", { name: "Reorder To do" }).boundingBox();
  const to = await row(page, "Backlog").boundingBox();
  if (!from || !to) throw new Error("rows not laid out");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(
      from.x + from.width / 2,
      from.y + ((to.y + to.height - from.y) * step) / 8,
    );
  }
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual(["Backlog", "To do", "Done", "In progress"]);

  await page.goto("./#/projects/MBW/board");
  await expect.poll(() => columns(page)).toEqual(["Backlog", "To do", "Done", "In progress"]);
});

test("S19-04 a status is added at the end, up to 20", async ({ page }) => {
  await openSettings(page);
  const field = section(page).getByRole("textbox", { name: "New status name" });
  await field.fill("Review");
  await section(page)
    .getByRole("button", { name: /^Category of the new status/ })
    .click();
  await page.getByRole("menuitemradio", { name: "In progress" }).click();
  await section(page).getByRole("button", { name: "Add status" }).click();
  await expect
    .poll(() => names(page))
    .toEqual(["Backlog", "To do", "In progress", "Done", "Review"]);
  await expect(
    row(page, "Review").getByRole("button", { name: "Category of Review: In progress" }),
  ).toBeVisible();

  for (let n = 6; n <= 20; n++) {
    await field.fill(`Step ${n}`);
    await field.press("Enter");
    await expect(nameField(page, `Step ${n}`)).toBeVisible();
  }
  await expect(section(page)).toContainText("A project can have up to 20 statuses");
  await expect(section(page).getByRole("textbox", { name: "New status name" })).toHaveCount(0);
});

test("S19-05 deleting a status moves its tasks where chosen", async ({ page }) => {
  await openSettings(page);
  await menu(page, "To do", "Delete status…");
  const dialog = page.getByRole("dialog", { name: "Delete status “To do”?" });
  await expect(dialog).toContainText("Its 3 tasks move to the status you choose.");
  await dialog.getByRole("radio", { name: "In progress" }).check();
  await dialog.getByRole("button", { name: "Delete status" }).click();
  await expect(nameField(page, "To do")).toHaveCount(0);
  await expect(section(page).getByRole("textbox", { name: "New status name" })).toBeFocused();

  await page.goto("./#/projects/MBW/list?task=MBW-6");
  const panel = page
    .getByRole("complementary", { name: "Task MBW-6" })
    .or(page.getByRole("dialog", { name: "Task MBW-6" }));
  await expect(panel.getByRole("button", { name: /^Status: In progress/ })).toBeVisible();
  await panel.getByRole("button", { name: "History" }).click();
  await expect(panel).toContainText("Moved from To do to In progress when To do was deleted");

  // The last status cannot be deleted.
  await page.goto("./#/projects/MBW/settings");
  for (const status of ["Backlog", "In progress"]) {
    await menu(page, status, "Delete status…");
    await page.getByRole("dialog").getByRole("button", { name: "Delete status" }).click();
    await expect(nameField(page, status)).toHaveCount(0);
  }
  await row(page, "Done").getByRole("button", { name: "More actions for Done" }).click();
  await expect(page.getByRole("menuitem", { name: "Delete status…" })).toBeDisabled();
});

test("S19-06 an archived project shows its statuses read-only", async ({ page }) => {
  await page.goto("./#/projects/GST/settings");
  await page.getByRole("button", { name: "Archive project…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Archive project" }).click();
  // Archiving goes back to the projects; the settings stay reachable.
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await page.goto("./#/projects/GST/settings");
  await expect(page.getByText("This project is archived")).toBeVisible();
  await expect(section(page)).toContainText("Done");
  await expect(section(page).getByRole("textbox")).toHaveCount(0);
  await expect(section(page).getByRole("button")).toHaveCount(0);
});

test("S19-07 the statuses section works by keyboard and fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openSettings(page);
  await nameField(page, "Backlog").focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("Ideas");
  await page.keyboard.press("Enter");
  await expect(nameField(page, "Ideas")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(section(page).getByRole("button", { name: /^Category of Ideas/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(section(page).getByRole("button", { name: "More actions for Ideas" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Move down" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => names(page)).toEqual(["To do", "Ideas", "In progress", "Done"]);
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(sideways).toBe(false);
});

for (const theme of ["light", "dark"] as const) {
  test(`S19-07 the statuses section has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await openSettings(page, theme);
    const results = await new AxeBuilder({ page })
      .include('section[aria-labelledby="project-statuses"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
