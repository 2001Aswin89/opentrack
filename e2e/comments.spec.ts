import { expect, test, type Page } from "@playwright/test";

/** Comments in the task drawer, in the demo (docs/TEST-PLAN.md S34-09). */

const drawer = (page: Page) =>
  page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));

test("S34-09 a comment written in the drawer is kept across a reload", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("link", { name: "Design the home page" }).click();
  const panel = drawer(page);
  const comments = panel.getByRole("region", { name: "Comments" });
  await expect(comments.getByText("No comments yet.")).toBeVisible();

  await comments.getByLabel("Add a comment").fill("Use the **new** logo");
  await comments.getByLabel("Add a comment").press("Control+Enter");
  await expect(comments.getByText("Use the new logo")).toBeVisible();
  await expect(comments.locator("strong", { hasText: "new" })).toBeVisible();

  await page.reload();
  await expect(
    drawer(page).getByRole("region", { name: "Comments" }).getByText("Use the new logo"),
  ).toBeVisible();
});
