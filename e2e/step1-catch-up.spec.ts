import { expect, test, type Page } from "@playwright/test";

/** Step 1 scenarios added by the test catch-up (docs/TEST-PLAN.md section 6). */

const openNewProject = async (page: Page) => {
  await page.getByRole("button", { name: "New project" }).first().click();
  return page.getByRole("dialog", { name: "New project" });
};

test("S1-07 an empty name and a malformed key are refused on the field", async ({ page }) => {
  await page.goto("./");
  const dialog = await openNewProject(page);
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(dialog.getByText("Enter a project name.")).toBeVisible();
  await expect(dialog.getByLabel("Project name")).toHaveAttribute("aria-invalid", "true");

  await dialog.getByLabel("Project name").fill("Website");
  await dialog.getByLabel("Key (optional)").fill("w");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(
    dialog.getByText("Use 2 to 10 capital letters or digits, starting with a letter."),
  ).toBeVisible();

  // Typed keys are tidied as you type: lower case becomes upper case, symbols are dropped.
  await dialog.getByLabel("Key (optional)").fill("we-b!");
  await expect(dialog.getByLabel("Key (optional)")).toHaveValue("WEB");
  // Nothing was saved by the refused attempts.
  await expect(page.getByRole("main").getByRole("link", { name: /Website/ })).toHaveCount(0);
});

test("S1-11 a theme change in one tab applies in another open tab", async ({ page, context }) => {
  await page.goto("./#/settings");
  const other = await context.newPage();
  await other.goto("./");
  await expect(other.locator("html")).not.toHaveClass(/\bdark\b/);

  await page.locator("label").filter({ hasText: "Dark" }).first().click();
  await expect(other.locator("html")).toHaveClass(/\bdark\b/);
});

test("S1-17 a change in one tab appears in another open tab without a reload", async ({
  page,
  context,
}) => {
  await page.goto("./");
  const other = await context.newPage();
  await other.goto("./");
  const otherNav = other.getByRole("navigation", { name: "Main" });
  await expect(otherNav.getByRole("link", { name: /Malabar Bakes website/ })).toBeVisible();

  const dialog = await openNewProject(page);
  await dialog.getByLabel("Project name").fill("Invoices");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();

  await expect(other.getByRole("main").getByRole("link", { name: /Invoices/ })).toBeVisible();
});

test.describe("with browser storage blocked", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException("Storage is disabled", "SecurityError");
        },
      });
    });
  });

  test("S1-16 the demo still works, in memory", async ({ page }) => {
    await page.goto("./");
    const blocked = await page.evaluate(() => {
      try {
        return window.localStorage === undefined;
      } catch {
        return true;
      }
    });
    expect(blocked).toBe(true);
    await expect(
      page.getByRole("main").getByRole("link", { name: /Malabar Bakes website/ }),
    ).toBeVisible();
    const dialog = await openNewProject(page);
    await dialog.getByLabel("Project name").fill("Invoices");
    await dialog.getByRole("button", { name: "Create project" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();

    // The theme can still be chosen for this visit.
    await page.getByRole("button", { name: "Account and theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  });
});

/** Heights of every visible button and sidebar link on the page. */
async function targetHeights(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("button, nav[aria-label='Main'] a")]
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && !el.closest(".sr-only");
      })
      .map((el) => ({
        name: el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "",
        height: Math.round(el.getBoundingClientRect().height),
      })),
  );
}

test("S1-20 with a mouse, buttons and sidebar links are at least 24 px tall", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("./");
  await expect(page.getByRole("main").getByRole("link").first()).toBeVisible();
  const small = (await targetHeights(page)).filter((t) => t.height < 24);
  expect(small).toEqual([]);
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("S1-20 buttons and sidebar links are at least 44 px tall", async ({ page }) => {
    await page.goto("./");
    await expect(page.getByRole("main").getByRole("link").first()).toBeVisible();
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("dialog", { name: "Main" })).toBeVisible();
    const small = (await targetHeights(page)).filter((t) => t.height < 44);
    expect(small).toEqual([]);
  });
});
