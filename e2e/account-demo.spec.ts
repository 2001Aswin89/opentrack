import { expect, test } from "@playwright/test";

/** The demo has no accounts (docs/TEST-PLAN.md S58-10): no Your account, no Sign out. */

test("S58-10 the demo has no account section and no sign-out", async ({ page }) => {
  await page.goto("./#/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your account" })).toHaveCount(0);
  await page.getByRole("button", { name: "Account and theme" }).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toHaveCount(0);
});
