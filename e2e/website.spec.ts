import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * M4 step 4: the project website (docs/TEST-PLAN.md S43-01 to S43-06). Like landing.spec.ts, the
 * site is built under /plotstead/ and pages are opened relative to /plotstead/demo/.
 */

const LANDING = "../";
const INSTALL = "../install/";
const REPOSITORY = "https://github.com/2001Aswin89/plotstead";

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
}

async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

test("S43-01 Self-host it opens the install page, and the header and footer link it", async ({
  page,
}) => {
  await page.goto(LANDING);
  const hero = page.getByRole("main").getByRole("link", { name: "Self-host it" }).first();
  await expect(hero).toHaveAttribute("href", "/plotstead/install/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Self-host it" })).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("link", { name: "Self-host it" })).toHaveAttribute(
    "href",
    "/plotstead/install/",
  );
  await expect(footer.getByRole("link", { name: "Self-hosting docs" })).toHaveAttribute(
    "href",
    `${REPOSITORY}/blob/main/docker/README.md`,
  );
  await hero.click();
  await expect(page).toHaveURL(/\/plotstead\/install\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Install Plotstead" })).toBeVisible();
});

test("S43-02 the three steps show the commands and lead to the install page", async ({ page }) => {
  await page.goto(LANDING);
  const steps = page.getByRole("region", { name: "Run it in three steps" });
  for (const title of ["Get Plotstead", "Set a password", "Start it"]) {
    await expect(steps.getByRole("heading", { level: 3, name: title })).toBeVisible();
  }
  await expect(steps.getByText(`git clone ${REPOSITORY}.git`)).toBeVisible();
  await expect(steps.getByText("docker compose up -d --build")).toBeVisible();
  await steps.getByRole("link", { name: "Read the install guide" }).click();
  await expect(page).toHaveURL(/\/plotstead\/install\/$/);
});

test("S43-03 the install page shows both guides, sign-in note first, with links to GitHub", async ({
  page,
}) => {
  await page.goto(INSTALL);
  for (const [jump, heading] of [
    ["On a server", "Plotstead on a 1 GB virtual server"],
    ["On your computer", "Plotstead on your own computer"],
  ] as const) {
    const guide = page.getByRole("region", { name: jump });
    await expect(guide.getByRole("heading", { level: 2, name: heading })).toBeVisible();
    // The note on the first sign-in comes before the guide's first command.
    const order = await guide.evaluate((el) => {
      const warning = [...el.querySelectorAll("aside")].findIndex((a) =>
        a.textContent?.includes("Your first sign-in."),
      );
      const aside = el.querySelectorAll("aside")[warning];
      const firstCode = el.querySelector("pre");
      return warning >= 0 && !!firstCode && !!aside
        ? aside.compareDocumentPosition(firstCode) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0;
    });
    expect(order).toBeTruthy();
    await page.getByRole("navigation", { name: "Where to run it" }).getByText(jump).click();
    await expect(page).toHaveURL(new RegExp(`#${jump === "On a server" ? "server" : "computer"}$`));
  }
  const hrefs = await page
    .getByRole("main")
    .locator("a[href]")
    .evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  expect(hrefs).toContain(`${REPOSITORY}/blob/main/docker/README.md#4-upgrading`);
  expect(
    hrefs.filter((href) => href.includes("README.md") && !href.startsWith("https://")),
  ).toEqual([]);
});

test("S43-03 long commands scroll inside their box on a phone, not the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto(INSTALL);
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    boxes: [...document.querySelectorAll("main pre")].filter(
      (pre) => pre.scrollWidth > pre.clientWidth,
    ).length,
  }));
  expect(widths.page).toBeLessThanOrEqual(0);
  expect(widths.boxes).toBeGreaterThan(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("S43-04 the common questions answer what self-hosters ask", async ({ page }) => {
    await page.goto(LANDING);
    for (const [question, answer] of [
      ["What does it cost?", /^Nothing\./],
      ["Where is my data?", /^In the demo, only in your browser/],
      ["Can I host it today?", /asks for a setup token/],
      ["Can my team use it together?", /^Yes\. On your own server, owners and admins invite/],
      ["How do I back up or move my data?", /^Download an export in Settings/],
      ["Do you track visitors?", /^No\./],
    ] as const) {
      await page.getByText(question).click();
      await expect(page.getByText(answer)).toBeVisible();
    }
  });

  test("S43-06 the install page reads in full without JavaScript", async ({ page }) => {
    await page.goto(INSTALL);
    for (const name of [
      "Install Plotstead",
      "Plotstead on a 1 GB virtual server",
      "Plotstead on your own computer",
      "Everything else",
    ]) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    await expect(page.getByText("docker compose up -d --build").first()).toBeVisible();
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`S43-05 the task screenshot is the real ${theme} capture`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto(LANDING);
    const task = page.getByRole("img", { name: /A task open in the demo/ });
    await task.scrollIntoViewIfNeeded();
    await expect(task).toHaveAttribute("src", new RegExp(`/screenshots/task-${theme}\\.webp$`));
    await expect
      .poll(() => task.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
      .toEqual([2400, 1400]);
  });

  test(`S43-06 the install page has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await page.goto(INSTALL);
    await expect(page.getByRole("heading", { level: 1, name: "Install Plotstead" })).toBeVisible();
    expect(await axeViolations(page)).toEqual([]);
  });
}

test("S43-06 the install page has no sideways scroll on a 320 px phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(INSTALL);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
