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

for (const theme of ["light", "dark"]) {
  test(`S36-01 comments, and a comment being edited, have no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    const AxeBuilder = (await import("@axe-core/playwright")).default;
    const audit = async () =>
      // The drawer only (side panel or dialog): the list behind it has its own audit, and
      // checking the whole page twice ran past the time limit on a busy machine.
      (
        await new AxeBuilder({ page })
          .include('aside[aria-labelledby], [role="dialog"]')
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);

    await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
    await page.goto("./#/projects/MBW/list?task=MBW-1");
    const comments = drawer(page).getByRole("region", { name: "Comments" });
    await comments.getByLabel("Add a comment").fill("A note");
    await comments.getByRole("button", { name: "Comment" }).click();
    await expect(comments.getByText("A note")).toBeVisible();
    expect(await audit()).toEqual([]);
    await comments.getByRole("button", { name: "Edit comment" }).click();
    await expect(comments.getByLabel("Edit your comment")).toBeFocused();
    expect(await audit()).toEqual([]);
  });
}
