import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { bigProjectData, useDemoData } from "./fixtures";

/** M2.5 step 1: the labels manager in Settings (docs/TEST-PLAN.md, S18-01 to S18-06). */

const section = (page: Page) => page.getByRole("region", { name: "Labels" });
const nameField = (page: Page, name: string) =>
  section(page).getByRole("textbox", { name: `Name of label ${name}`, exact: true });
const row = (page: Page, name: string) =>
  section(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("textbox", { name: `Name of label ${name}`, exact: true }) });
const taskRow = (page: Page, title: string) =>
  page
    .getByRole("main")
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: title }) });

async function openSettings(page: Page, theme: "light" | "dark" = "light") {
  await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
  await page.goto("./#/settings");
  await expect(nameField(page, "Admin")).toBeVisible();
}

test("S18-01 Settings lists the labels by name with their colour and use", async ({ page }) => {
  await openSettings(page);
  const names = await section(page)
    .getByRole("textbox", { name: /^Name of label / })
    .evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
  expect(names).toEqual(["Admin", "Client feedback", "Design", "Invoice", "Urgent", "Waiting"]);
  await expect(row(page, "Admin")).toContainText("3 tasks");
  await expect(
    row(page, "Admin").getByRole("button", { name: /^Colour of label Admin: Gray$/ }),
  ).toBeVisible();
});

test("S18-01 with no labels the section says so and offers to add one", async ({ page }) => {
  await useDemoData(page, bigProjectData(1));
  await page.goto("./#/settings");
  await expect(section(page)).toContainText("No labels yet");
  await expect(section(page).getByRole("textbox", { name: "New label name" })).toBeVisible();
});

test("S18-02 a label is renamed in place, and bad names are refused", async ({ page }) => {
  await openSettings(page);
  const admin = nameField(page, "Admin");
  await admin.fill("Paperwork");
  await admin.press("Enter");
  const paperwork = nameField(page, "Paperwork");
  await expect(paperwork).toHaveValue("Paperwork");

  // Empty: refused with a message; Escape brings the name back.
  await paperwork.fill("");
  await paperwork.press("Enter");
  await expect(row(page, "Paperwork")).toContainText("Enter a name.");
  await paperwork.press("Escape");
  await expect(paperwork).toHaveValue("Paperwork");

  // Another label's name, in other letter case: refused when leaving the field.
  await paperwork.fill("design");
  await paperwork.press("Tab");
  await expect(row(page, "Paperwork")).toContainText("A label with that name already exists");
  await expect(nameField(page, "Design")).toHaveValue("Design");

  await page.goto("./#/projects/MBW/list");
  await expect(taskRow(page, "Set up the domain and hosting")).toContainText("Paperwork");
});

test("S18-03 a label's colour is changed from its swatch", async ({ page }) => {
  await openSettings(page);
  await section(page).getByRole("button", { name: "Colour of label Design: Purple" }).click();
  await page.getByRole("dialog").locator("label").filter({ hasText: "Teal" }).click();
  await page.keyboard.press("Escape");
  await expect(
    section(page).getByRole("button", { name: "Colour of label Design: Teal" }),
  ).toBeVisible();

  await page.goto("./#/projects/MBW/list");
  const chip = taskRow(page, "Onam special banner").getByText("Design", { exact: true });
  await expect(chip).toHaveAttribute("style", /--cat-teal-bg/);
});

test("S18-04 deleting a label asks first and takes it off every task", async ({ page }) => {
  await openSettings(page);
  await row(page, "Invoice").getByRole("button", { name: "Delete label Invoice" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Delete label “Invoice”?" });
  await expect(confirm).toContainText("It will be taken off 2 tasks");
  await confirm.getByRole("button", { name: "Delete label" }).click();
  await expect(nameField(page, "Invoice")).toHaveCount(0);
  await expect(section(page).getByRole("textbox", { name: "New label name" })).toBeFocused();

  await page.goto("./#/projects/MBW/list");
  // The title says "invoice"; the label chip said "Invoice".
  const advance = taskRow(page, "Send the advance invoice (50%)");
  await expect(advance).toBeVisible();
  await expect(advance).not.toContainText("Invoice");
  await page
    .getByRole("search", { name: "Filter tasks" })
    .getByRole("button", { name: "Labels" })
    .click();
  await expect(page.getByRole("menuitemcheckbox", { name: "Invoice" })).toHaveCount(0);
  await expect(page.getByRole("menuitemcheckbox", { name: "Design" })).toBeVisible();
});

test("S18-05 a new label is added with a colour; an existing name is refused", async ({ page }) => {
  await openSettings(page);
  await section(page).getByRole("button", { name: "Colour of the new label: Gray" }).click();
  await page.getByRole("dialog").locator("label").filter({ hasText: "Blue" }).click();
  await page.keyboard.press("Escape");
  const field = section(page).getByRole("textbox", { name: "New label name" });
  await field.fill("Photos");
  await section(page).getByRole("button", { name: "Add label" }).click();
  await expect(nameField(page, "Photos")).toBeVisible();
  await expect(row(page, "Photos")).toContainText("0 tasks");
  await expect(row(page, "Photos").getByRole("button", { name: /Blue$/ })).toBeVisible();
  await expect(field).toHaveValue("");

  await field.fill("PHOTOS");
  await field.press("Enter");
  await expect(section(page)).toContainText("A label with that name already exists");
});

test("S18-06 the labels section works by keyboard and fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openSettings(page);
  await nameField(page, "Waiting").focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.type("On hold");
  await page.keyboard.press("Enter");
  await expect(nameField(page, "On hold")).toBeFocused();
  // Tab reaches the label's delete button; Enter opens the confirmation, Escape cancels.
  await page.keyboard.press("Tab");
  await expect(section(page).getByRole("button", { name: "Delete label On hold" })).toBeFocused();
  await page.keyboard.press("Enter");
  // Focus starts on Cancel once the dialog is ready for keys.
  await expect(page.getByRole("alertdialog").getByRole("button", { name: "Cancel" })).toBeFocused();
  // Let the dialog finish opening: from Next.js 16.4.6 an Escape sent within milliseconds of
  // the focus move could arrive before the dialog listens for it (no person is that fast).
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished)),
  );
  await page.keyboard.press("Escape");
  await expect(nameField(page, "On hold")).toBeVisible();
  const sideways = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(sideways).toBe(false);
});

for (const theme of ["light", "dark"] as const) {
  test(`S18-06 the labels section has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await openSettings(page, theme);
    const results = await new AxeBuilder({ page })
      .include('section[aria-labelledby="settings-labels"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
