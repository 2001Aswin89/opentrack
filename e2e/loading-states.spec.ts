import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * Loading states are shimmer placeholders shaped like the content, never spinners or loading text
 * (docs/TEST-PLAN.md, L-01 to L-08). `?latency=` slows every data call so the shimmer stays up.
 */

const SLOW = 1500;

/** A busy region in `scope` with this label, filled with shimmer placeholders. */
async function expectShimmer(scope: Page | Locator, label: string) {
  const region = scope.getByRole("status").filter({ hasText: label });
  await expect(region).toHaveAttribute("aria-busy", "true");
  expect(await region.locator(".skeleton-shimmer").count()).toBeGreaterThan(2);
  return region;
}

async function expectNoSpinnerOrLoadingText(page: Page) {
  expect(await page.locator(".animate-spin").count()).toBe(0);
  // "Loading …" exists only as screen-reader text inside a busy region, never on screen.
  // Read in one go: these elements go away when loading ends, so a list of them can go stale.
  const onScreen = await page
    .getByText(/loading/i)
    .evaluateAll((elements) =>
      elements.filter((el) => !el.classList.contains("sr-only")).map((el) => el.textContent),
    );
  expect(onScreen).toEqual([]);
}

test("L-01 the projects page shows shimmer rows, then the projects", async ({ page }) => {
  await page.goto(`./?latency=${SLOW}#/`);
  const main = page.getByRole("main");
  const region = await expectShimmer(main, "Loading projects");
  await expectNoSpinnerOrLoadingText(page);
  await expect(main.getByRole("link", { name: /Malabar Bakes website/ })).toBeVisible();
  await expect(region).toBeHidden();
});

test("L-02 the sidebar shows shimmer rows while projects load", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`./?latency=${SLOW}#/`);
  const nav = page.getByRole("navigation", { name: "Main" });
  await expectShimmer(nav, "Loading projects");
  await expect(nav.getByRole("link", { name: /Malabar Bakes website/ })).toBeVisible();
});

test("L-03 a project board shows a board-shaped shimmer and a breadcrumb shimmer", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Longer than the others: this test makes several checks while the shimmer is up.
  await page.goto(`./?latency=${SLOW * 2}#/projects/MBW/board`);
  await expectShimmer(page.getByRole("main"), "Loading project");
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
  expect(await crumbs.locator(".skeleton-shimmer").count()).toBe(1);
  await expectNoSpinnerOrLoadingText(page);
  await expect(
    page.getByRole("heading", { level: 1, name: "Malabar Bakes website" }),
  ).toBeVisible();
  await expect(crumbs.getByText("Malabar Bakes website")).toBeVisible();
});

test("L-04 the task preview shows its own shimmer after the project loads", async ({ page }) => {
  await page.goto(`./?latency=${SLOW}#/projects/MBW/list`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Malabar Bakes website" }),
  ).toBeVisible();
  await expectShimmer(page.getByRole("main"), "Loading tasks");
  await expect(page.getByText("Design the home page")).toBeVisible();
});

test("L-05 project settings show a form-shaped shimmer", async ({ page }) => {
  await page.goto(`./?latency=${SLOW}#/projects/MBW/settings`);
  await expectShimmer(page.getByRole("main"), "Loading project");
  await expect(page.getByLabel("Project name")).toHaveValue("Malabar Bakes website");
});

test("L-06 a saving button shimmers instead of spinning, and is marked busy", async ({ page }) => {
  await page.goto(`./?latency=${SLOW}#/`);
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Invoices");
  const save = dialog.getByRole("button", { name: "Create project" });
  await save.click();
  await expect(save).toHaveAttribute("aria-busy", "true");
  await expect(save).toHaveClass(/pending-shimmer/);
  await expectNoSpinnerOrLoadingText(page);
  await expect(page.getByRole("heading", { level: 1, name: "Invoices" })).toBeVisible();
});

test("L-07 with reduced motion the shimmer stands still", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Longer than the others: the shimmer must still be there when its style is read.
  await page.goto(`./?latency=${SLOW * 4}#/`);
  const shimmer = page.getByRole("main").locator(".skeleton-shimmer").first();
  await expect(shimmer).toBeVisible();
  // Polled: one shimmer can replace another while the page starts, so a single read may land on
  // an element that is already gone.
  await expect
    .poll(() => shimmer.evaluate((el) => getComputedStyle(el).animationName))
    .toBe("none");
});

for (const theme of ["light", "dark"] as const) {
  test(`L-08 loading placeholders pass axe (${theme} theme)`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("opentrack.theme", value), theme);
    await page.goto(`./?latency=4000#/projects/MBW/board`);
    await expect(
      page
        .getByRole("main")
        .getByRole("status")
        .filter({ hasText: /^Loading project$/ }),
    ).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test.describe("before the app starts", () => {
  test.use({ javaScriptEnabled: false });

  test("L-09 the prebuilt page shows a neutral shimmer, not the projects page", async ({
    page,
  }) => {
    await page.goto("./#/projects/MBW/board");
    const main = page.getByRole("main");
    await expect(main.getByRole("status").filter({ hasText: /^Loading page$/ })).toBeAttached();
    await expect(main.getByText("Loading projects")).toHaveCount(0);
    expect(await page.getByRole("navigation", { name: "Breadcrumb" }).count()).toBe(0);
  });
});

test("S3-21 when loading fails, the projects page offers Try again", async ({ page }) => {
  await page.goto(`./?failRate=1#/`);
  const alert = page.getByRole("main").getByRole("alert");
  // Unknown failures are retried twice before the error shows.
  await expect(alert).toContainText("Something went wrong. Try again.", { timeout: 15_000 });
  await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
});
