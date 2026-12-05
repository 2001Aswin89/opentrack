import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

/**
 * M1 step 8: the landing page and the static site (docs/TEST-PLAN.md, S8-01 to S8-11). The tests
 * build the site under /plotstead/, like a GitHub Pages project site (playwright.config.ts), and
 * open demo pages relative to /plotstead/demo/, so the landing page is "../".
 */

const LANDING = "../";
const HERO = "Project tracking you can host yourself";
const SECTIONS = [
  HERO,
  "Made for people who run their own work",
  "Run it in three steps",
  "What works today",
  "Common questions",
  "See it for yourself",
];

const heroHeading = (page: Page) => page.getByRole("heading", { level: 1, name: HERO });
const demoLink = (page: Page) => page.getByRole("link", { name: "Try the demo" }).first();
const loaded = (image: Locator) =>
  image.evaluate((el: HTMLImageElement) => (el.complete ? el.naturalWidth : 0));

async function useTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
}

test("S63-02 what works today includes team work and export, with no gap in the grid", async ({
  page,
}) => {
  await page.goto(LANDING);
  const section = page.getByRole("region", { name: "What works today" });
  await expect(section.getByRole("heading", { level: 3, name: "Work as a team" })).toBeVisible();
  await expect(
    section.getByRole("heading", { level: 3, name: "Take your data with you" }),
  ).toBeVisible();
  expect((await section.getByRole("heading", { level: 3 }).count()) % 2).toBe(0);
});

test("S8-01 the landing page leads to the demo", async ({ page }) => {
  await page.goto(LANDING);
  await expect(heroHeading(page)).toBeVisible();
  await demoLink(page).click();
  await expect(page).toHaveURL(/\/plotstead\/demo\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Malabar Bakes website/ }).first()).toBeVisible();
});

test("S8-05 under a base path every file loads, folders redirect and missing pages get the 404 page", async ({
  page,
}) => {
  const failed: string[] = [];
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(LANDING);
  // The screenshots load lazily: bring each into view and wait for it.
  for (const image of await page.getByRole("img").all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => loaded(image)).toBeGreaterThan(0);
  }
  const icons = await page
    .locator('link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href));
  expect(icons).toHaveLength(3);
  for (const href of icons) {
    expect(href).toContain("/plotstead/");
    expect((await page.request.get(href)).status(), href).toBe(200);
  }
  expect(failed).toEqual([]);

  // A folder address without its slash is redirected, as GitHub Pages does.
  await page.goto("/plotstead/demo");
  await expect(page).toHaveURL(/\/plotstead\/demo\/$/);
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();

  const missing = await page.goto("/plotstead/no/such/page");
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(heroHeading(page)).toBeVisible();
});

for (const size of [
  { width: 1280, height: 720 },
  { width: 375, height: 667 },
]) {
  test(`S8-06 the hero fits the first screen at ${size.width} x ${size.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto(LANDING);
    for (const part of [
      heroHeading(page),
      page.getByText("Free and open source, for freelancers and small businesses."),
      demoLink(page),
    ]) {
      const box = await part.boundingBox();
      expect(box, `${part}`).not.toBeNull();
      expect(box!.y + box!.height).toBeLessThanOrEqual(size.height);
    }
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("S8-07 the landing page reads in full and its links work", async ({ page }) => {
    await page.goto(LANDING);
    for (const name of SECTIONS) {
      await expect(page.getByRole("heading", { name })).toBeVisible();
    }
    // The questions open without scripts (native details).
    await page.getByText("Where is my data?").click();
    await expect(page.getByText(/^In the demo, only in your browser/)).toBeVisible();

    const board = page.getByRole("img", { name: /board for a bakery website/ });
    await board.scrollIntoViewIfNeeded();
    await expect.poll(() => loaded(board)).toBeGreaterThan(0);

    const demo = await demoLink(page).getAttribute("href");
    expect(demo).toBe("/plotstead/demo/");
    expect((await page.request.get(demo!)).status()).toBe(200);
  });
});

for (const theme of ["light", "dark"] as const) {
  test(`S8-08 the screenshots are the real ${theme} captures, in the ${theme} theme`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await page.goto(LANDING);
    const board = page.getByRole("img", { name: /board for a bakery website/ });
    const phone = page.getByRole("img", { name: /as a list on a phone/ });
    await expect(board).toHaveAttribute("src", new RegExp(`/screenshots/board-${theme}\\.webp$`));
    await expect(phone).toHaveAttribute(
      "src",
      new RegExp(`/screenshots/phone-list-${theme}\\.webp$`),
    );
    // Captured at twice the size of the demo screens (scripts/capture-screenshots.mts).
    await phone.scrollIntoViewIfNeeded();
    expect(
      await board.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]),
    ).toEqual([2640, 1200]);
    await expect
      .poll(() => phone.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight]))
      .toEqual([780, 1688]);
  });
}

test("S8-09 a shared link shows a title, description and a 1200 x 630 image", async ({ page }) => {
  await page.goto(LANDING);
  const meta = (key: string) =>
    page.locator(`meta[property="${key}"], meta[name="${key}"]`).getAttribute("content");
  expect(await meta("og:title")).toBe(`Plotstead: ${HERO.toLowerCase()}`);
  expect(await meta("og:description")).toContain("for freelancers and small businesses");
  expect(await meta("og:image:width")).toBe("1200");
  expect(await meta("og:image:height")).toBe("630");
  expect(await meta("twitter:card")).toBe("summary_large_image");
  // Absolute, because previews are fetched by other sites (PLOTSTEAD_SITE_URL is set for the tests).
  const image = await meta("og:image");
  expect(image).toBe("http://localhost:4173/plotstead/og-image.png");
  const response = await page.request.get(image!);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("S8-10 the demo links back to the landing page", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("link", { name: "About Plotstead" }).click();
  await expect(page).toHaveURL(/\/plotstead\/$/);
  await expect(heroHeading(page)).toBeVisible();
});

test("S8-11 the favicon follows the browser's light or dark setting", async ({ page }) => {
  await page.goto(LANDING);
  const href = await page.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute("href");
  await page.goto(href!);
  const ring = () => page.locator("path").evaluate((el) => getComputedStyle(el).stroke);
  await page.emulateMedia({ colorScheme: "light" });
  const light = await ring();
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await ring();
  expect(light).toMatch(/^rgb/);
  expect(dark).toMatch(/^rgb/);
  expect(dark).not.toBe(light);
});

for (const theme of ["light", "dark"] as const) {
  test(`S8-02 the logo shows in the header and footer (${theme} theme)`, async ({ page }) => {
    await useTheme(page, theme);
    await page.goto(LANDING);
    for (const mark of [
      page.getByRole("banner").locator("svg").first(),
      page.getByRole("contentinfo").locator("svg").first(),
    ]) {
      await expect(mark).toBeVisible();
      const [ring, dot, background] = await mark.evaluate((svg) => [
        getComputedStyle(svg.querySelector("path")!).stroke,
        getComputedStyle(svg.querySelector("circle")!).fill,
        getComputedStyle(document.body.firstElementChild!).backgroundColor,
      ]);
      expect(ring).not.toBe(background);
      expect(dot).not.toBe(ring);
    }
  });

  test(`S8-03 the landing page has no WCAG 2.1 AA violations (${theme} theme)`, async ({
    page,
  }) => {
    await useTheme(page, theme);
    await page.goto(LANDING);
    await page.getByText("What does it cost?").click();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test("S8-03 the 404 page has no WCAG 2.1 AA violations", async ({ page }) => {
  await page.goto("/plotstead/missing");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
});

for (const width of [320, 375]) {
  test(`S8-03 no sideways scrolling on a ${width} px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto(LANDING);
    await expect(heroHeading(page)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });
}
