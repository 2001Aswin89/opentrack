import { expect, test, type Page } from "@playwright/test";

/** M1.5 step 2: the command palette (docs/TEST-PLAN.md, S10-01 to S10-06). */

const palette = (page: Page) => page.getByRole("dialog", { name: "Command palette" });
const field = (page: Page) => page.getByRole("combobox", { name: /Search commands/ });

async function openPalette(page: Page, text = "") {
  await page.keyboard.press("ControlOrMeta+k");
  await expect(palette(page)).toBeVisible();
  if (text) await field(page).fill(text);
}

async function choose(page: Page, option: string | RegExp) {
  await page.getByRole("option", { name: option }).first().click();
  await expect(palette(page)).toBeHidden();
}

test("S63-01 the palette's field shows the focus outline inside it", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await openPalette(page);
  await expect(field(page)).toBeFocused();
  const outline = await field(page).evaluate((el) => {
    const style = getComputedStyle(el);
    const probe = document.createElement("span");
    probe.style.color = "var(--accent)";
    document.body.append(probe);
    const accent = getComputedStyle(probe).color;
    probe.remove();
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      offset: parseFloat(style.outlineOffset),
      matchesAccent: style.outlineColor === accent,
    };
  });
  expect(outline.style).toBe("solid");
  expect(outline.width).toBeGreaterThan(0);
  expect(outline.matchesAccent).toBe(true);
  // Inside the field: the dialog's edge would clip an outline drawn outside it.
  expect(outline.offset).toBeLessThanOrEqual(-outline.width);
});

test("S10-01 Ctrl+K opens the palette anywhere, the search button too, and focus returns", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list");
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await search.click();
  await page.keyboard.type("abc");
  await openPalette(page);
  await expect(field(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(palette(page)).toBeHidden();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("abc");

  const button = page.getByRole("button", { name: /^Search or jump to/ });
  await button.click();
  await expect(palette(page)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(palette(page)).toBeHidden();
  await expect(button).toBeFocused();
});

test("S10-02 typing narrows the list; Up, Down and Enter choose and run", async ({ page }) => {
  await page.goto("./#/");
  await openPalette(page, "theme");
  const options = page.getByRole("option");
  await expect(options).toHaveText([
    "Use the light theme",
    "Use the dark theme",
    "Use the system theme",
  ]);
  await expect(options.first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
  const active = await field(page).getAttribute("aria-activedescendant");
  expect(active).toBe(await options.nth(1).getAttribute("id"));
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(palette(page)).toBeHidden();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
});

test("S10-03 go to projects, views and settings", async ({ page }) => {
  await page.goto("./#/");
  await openPalette(page, "malabar");
  await choose(page, /^Malabar Bakes website/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Malabar Bakes website" }),
  ).toBeVisible();

  await openPalette(page, "list");
  await choose(page, "Malabar Bakes website: list");
  await expect(page).toHaveURL(/\/projects\/MBW\/list/);

  await openPalette(page, "malabar settings");
  await choose(page, "Malabar Bakes website: settings");
  await expect(page.getByRole("heading", { level: 1, name: "Project settings" })).toBeVisible();

  await openPalette(page, "all projects");
  await choose(page, "All projects");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("S10-04 actions: new task, new project and the shortcuts list", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await openPalette(page, "new task");
  await choose(page, "New task");
  await expect(page.getByRole("textbox", { name: "Add a task to Backlog" }).first()).toBeFocused();

  await page.goto("./#/");
  await openPalette(page);
  await expect(page.getByRole("option", { name: "New task" })).toHaveCount(0);
  await field(page).fill("new project");
  await choose(page, "New project");
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog.getByLabel("Project name")).toBeFocused();
  await page.keyboard.press("Escape");

  await openPalette(page, "keyboard");
  await choose(page, "Keyboard shortcuts");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
});

test("S10-05 a task key opens the task from anywhere; words search the current project", async ({
  page,
}) => {
  await page.goto("./#/settings");
  await openPalette(page, "mbw-5");
  const byKey = page.getByRole("group", { name: "Tasks" }).getByRole("option");
  await expect(byKey).toHaveText(/Set up the domain and hosting\s*MBW-5/);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Task title")).toHaveValue("Set up the domain and hosting");
  await expect(page).toHaveURL(/\/projects\/MBW.*task=MBW-5/);

  await page.goto("./#/projects/MBW/list");
  await openPalette(page, "whatsapp");
  await choose(page, /Add a WhatsApp order button/);
  await expect(page.getByLabel("Task title")).toHaveValue("Add a WhatsApp order button");
});

test("S10-06 says when nothing matches, and works with shortcuts turned off", async ({ page }) => {
  await page.goto("./#/settings");
  await page.getByLabel("Use single-key shortcuts").uncheck();
  await openPalette(page, "zzzz");
  await expect(
    page.getByRole("status").filter({ hasText: "Nothing matches “zzzz”." }),
  ).toBeVisible();
  await expect(page.getByRole("option")).toHaveCount(0);
});
