import { expect, test, type Page } from "@playwright/test";

const THEME_KEY = "opentrack.theme";

/** Click the visible option, as a user does (the radio input itself is visually hidden). */
const themeOption = (page: Page, name: string) =>
  page.locator("label").filter({ hasText: name }).first();

/** The visible notification (Radix also renders a hidden copy for screen-reader announcements). */
const toastItem = (page: Page, text: string) => page.locator("li").filter({ hasText: text });

test.describe("theme", () => {
  test("S1-08 a chosen theme is applied, remembered and sets the browser colour", async ({
    page,
  }) => {
    await page.goto("./#/dev/ui");
    await themeOption(page, "Dark").click();

    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#09090b");

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.getByRole("radio", { name: "Dark" }).first()).toBeChecked();

    await themeOption(page, "Light").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });

  test("S1-09 the stored theme is applied before any app code runs (no flash)", async ({
    page,
  }) => {
    await page.addInitScript((key) => localStorage.setItem(key, "dark"), THEME_KEY);
    // Block every JavaScript bundle: only the inline pre-paint script can set the theme.
    await page.route("**/_next/static/**/*.js", (route) => route.abort());
    await page.goto("./");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  });

  test("S1-10 System follows the operating-system setting", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("./#/dev/ui");
    await expect(page.getByRole("radio", { name: "System" }).first()).toBeChecked();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });
});

test.describe("dialogs, panels and notifications", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("./#/dev/ui");
  });

  test("S1-12 a confirmation starts on Cancel, closes with Escape and returns focus", async ({
    page,
  }) => {
    const trigger = page.getByRole("button", { name: "Delete task…" });
    await trigger.click();

    const dialog = page.getByRole("alertdialog", { name: "Delete task WEB-12?" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("S1-13 confirming runs the action and shows a notification", async ({ page }) => {
    await page.getByRole("button", { name: "Delete task…" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete task" }).click();
    await expect(page.getByRole("alertdialog")).toBeHidden();
    await expect(toastItem(page, "Task WEB-12 deleted (demo only).")).toBeVisible();
  });

  test("S1-14 the side panel opens with a title and closes from its close button", async ({
    page,
  }) => {
    await page.getByRole("button", { name: "Open task" }).click();
    const panel = page.getByRole("dialog", { name: "Send invoice to Asha" });
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toBeHidden();
  });

  test("S1-15 notifications appear and can be dismissed", async ({ page }) => {
    await page.getByRole("button", { name: "Show notification" }).click();
    const toast = toastItem(page, "Changes saved");
    await expect(toast).toBeVisible();
    await toast.getByRole("button", { name: "Close" }).click();
    await expect(toast).toBeHidden();
  });
});
