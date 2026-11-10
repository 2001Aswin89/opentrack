import { expect, test } from "@playwright/test";

/** The demo has no accounts or team (docs/TEST-PLAN.md S58-10, S61-10). */

test("S58-10 the demo has no account section and no sign-out", async ({ page }) => {
  await page.goto("./#/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your account" })).toHaveCount(0);
  await page.getByRole("button", { name: "Account and theme" }).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toHaveCount(0);
});

test("S61-10 the demo has no Members section, and assigns to you or nobody", async ({ page }) => {
  await page.goto("./#/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Members" })).toHaveCount(0);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./#/projects/MBW/list?task=MBW-6");
  const drawer = page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));
  await drawer.getByRole("button", { name: /^Assignee/ }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["Me", "Unassigned"]);
});
