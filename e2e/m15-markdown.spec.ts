import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** M1.5 step 5: Markdown descriptions (docs/TEST-PLAN.md, S13-01 and S13-04). */

const panel = (page: Page) => page.getByRole("complementary", { name: "Task MBW-9" });

async function openTask(page: Page, theme: "light" | "dark" = "light") {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((value) => localStorage.setItem("opentrack.theme", value), theme);
  await page.goto("./#/projects/MBW/list?task=MBW-9");
  await expect(panel(page).getByLabel("Task title")).toHaveValue(
    "Update the Google Business profile",
  );
}

test("S13-01 Preview shows the description formatted, and it is saved", async ({ page }) => {
  await openTask(page);
  await panel(page)
    .getByLabel("Description", { exact: true })
    .fill(
      "## Photos\n\nUpload **six** new ones:\n\n- [x] Shop front\n- [ ] Counter\n\n[Profile](https://example.com)",
    );
  await panel(page).getByRole("tab", { name: "Preview" }).click();
  const preview = panel(page).getByRole("tabpanel", { name: "Preview" });
  await expect(preview.getByRole("heading", { level: 4, name: "Photos" })).toBeVisible();
  await expect(preview.locator("strong")).toHaveText("six");
  await expect(preview.getByText("Done:", { exact: true })).toBeAttached();
  await expect(preview.getByText("Not done:", { exact: true })).toBeAttached();
  const link = preview.getByRole("link", { name: "Profile" });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow");

  // Saved: still there after a reload.
  await page.reload();
  await expect(panel(page).getByLabel("Description", { exact: true })).toHaveValue(
    /Upload \*\*six\*\*/,
  );
});

test("S13-04 an empty description previews as Nothing to preview", async ({ page }) => {
  await openTask(page);
  await panel(page).getByLabel("Description", { exact: true }).fill("");
  await panel(page).getByRole("tab", { name: "Preview" }).click();
  await expect(panel(page).getByText("Nothing to preview")).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`S13-04 the preview has no WCAG 2.1 AA violations (${theme} theme)`, async ({ page }) => {
    await openTask(page, theme);
    await panel(page)
      .getByLabel("Description", { exact: true })
      .fill(
        "# Plan\n\n> Note\n\n`code` and a [link](https://example.com)\n\n| A | B |\n| - | - |\n| 1 | 2 |",
      );
    await panel(page).getByRole("tab", { name: "Preview" }).click();
    await expect(panel(page).getByRole("heading", { level: 3, name: "Plan" })).toBeVisible();
    const results = await new AxeBuilder({ page })
      .include('[role="tabpanel"]')
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
