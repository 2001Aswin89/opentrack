import { expect, test } from "@playwright/test";

/**
 * The app on the server (docs/TEST-PLAN.md S25-01 to S25-03): the same screens as the demo, with
 * the data in Postgres. Runs only with `npm run test:server`, which starts the built server on a
 * fresh database. Not part of `npx playwright test`.
 */

test.skip(
  ({ baseURL }) => !baseURL?.includes(":3400"),
  "Run with npm run test:server (it starts the server on a fresh database).",
);

test("S25-01 the app opens on the server, knows the workspace and the person", async ({ page }) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(page.getByText("OpenTrack", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Account and theme" }).click();
  await expect(page.getByText("You", { exact: true })).toBeVisible();
  // The demo's own notes and controls are not here.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Demo: everything you create stays in this browser.")).toHaveCount(0);
  await page.goto("/app/settings");
  await expect(page.getByRole("button", { name: "Reset demo data…" })).toHaveCount(0);
});

test("S25-02 what is created is kept on the server, across a reload and for another browser", async ({
  page,
  browser,
  request,
}) => {
  await page.goto("/app");
  await page.getByRole("main").getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Server check");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Server check" })).toBeVisible();

  await page.getByRole("link", { name: "List" }).click();
  // An empty project offers New task; it opens the quick add field.
  await page.getByRole("banner").getByRole("button", { name: "New task" }).click();
  const field = page.getByRole("textbox", { name: /^Add a task to/ }).first();
  await expect(field).toBeFocused();
  await field.fill("Written to Postgres !high");
  await field.press("Enter");
  await expect(page.getByRole("link", { name: "Written to Postgres" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("link", { name: "Written to Postgres" })).toBeVisible();

  const projects = (await (await request.get("/api/v1/projects")).json()) as {
    data: { id: string; name: string }[];
  };
  const project = projects.data.find((p) => p.name === "Server check");
  expect(project).toBeDefined();
  const tasks = (await (await request.get(`/api/v1/tasks?projectId=${project?.id}`)).json()) as {
    data: { title: string; priority: number }[];
  };
  expect(tasks.data).toMatchObject([{ title: "Written to Postgres", priority: 3 }]);

  // Another browser, with nothing stored, sees the same work.
  const other = await (await browser.newContext()).newPage();
  await other.goto("/app");
  await expect(other.getByRole("link", { name: /Server check/ }).first()).toBeVisible();
});

test("S25-03 editing, moving and deleting work on the server, with Undo", async ({ page }) => {
  await page.goto("/app");
  await page.getByRole("main").getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Edits");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "List" }).click();
  await page.getByRole("banner").getByRole("button", { name: "New task" }).click();
  const field = page.getByRole("textbox", { name: /^Add a task to/ }).first();
  await expect(field).toBeFocused();
  await field.fill("Change me");
  await field.press("Enter");
  await page.getByRole("link", { name: "Change me" }).click();

  const panel = page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));
  const title = panel.getByLabel("Task title");
  await title.fill("Changed on the server");
  await title.press("Enter");
  await expect(page.getByRole("link", { name: "Changed on the server" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Changed on the server" })).toBeVisible();

  await page.getByRole("link", { name: "Changed on the server" }).click();
  await panel.getByRole("button", { name: "Delete task…" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete task" }).click();
  await expect(page.getByRole("link", { name: "Changed on the server" })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: "Changed on the server" })).toBeVisible();
});

test("S50-06 Upcoming lists what is due from Postgres, and a task can be ticked done", async ({
  page,
}) => {
  await page.goto("/app");
  await page.getByRole("main").getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Due soon");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await page.getByRole("link", { name: "List" }).click();
  await page.getByRole("banner").getByRole("button", { name: "New task" }).click();
  const field = page.getByRole("textbox", { name: /^Add a task to/ }).first();
  await field.fill("Send the quote ^today");
  await field.press("Enter");
  await expect(page.getByRole("link", { name: "Send the quote" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: /^Upcoming/ })
    .click();
  await expect(page).toHaveURL(/\/app\/upcoming$/);
  const today = page.getByRole("main").getByRole("region", { name: /^Today/ });
  await expect(today.getByRole("link", { name: "Send the quote" })).toBeVisible();
  await today.getByRole("checkbox", { name: /Send the quote$/ }).click();
  await expect(page.getByRole("main").getByRole("link", { name: "Send the quote" })).toHaveCount(0);
});

test("S29-10 settings download the workspace as an export file", async ({ page }) => {
  await page.goto("/app/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download export" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^opentrack-export-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await file.path();
  const { readFile } = await import("node:fs/promises");
  const document = JSON.parse(await readFile(path, "utf8")) as {
    schemaVersion: number;
    projects: { name: string }[];
  };
  expect(document.schemaVersion).toBe(1);
  expect(Array.isArray(document.projects)).toBe(true);
});

test("S31-03 screens have addresses without #, and old # links still land on them", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole("main").getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await dialog.getByLabel("Project name").fill("Paths");
  await dialog.getByLabel("Key").fill("PATH");
  await dialog.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Paths" })).toBeVisible();
  await expect(page).toHaveURL(/\/app\/projects\/PATH(\/board|\/list)?$/);

  await page.getByRole("link", { name: "List" }).click();
  await expect(page).toHaveURL(/\/app\/projects\/PATH\/list$/);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Paths" })).toBeVisible();
  await page.goBack();
  await expect(page).not.toHaveURL(/\/list$/);

  await page.goto("/app#/settings");
  await expect(page).toHaveURL(/\/app\/settings$/);
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();

  await page.goto("/app/projects/PATH/list");
  await expect(page.getByRole("heading", { level: 1, name: "Paths" })).toBeVisible();
});

test("S36-02 the app on the server has no WCAG 2.1 AA violations", async ({ page }) => {
  const AxeBuilder = (await import("@axe-core/playwright")).default;
  const audit = async () =>
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);

  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  expect(await audit()).toEqual([]);

  await page.goto("/app/settings");
  await expect(page.getByRole("link", { name: "Download export" })).toBeVisible();
  expect(await audit()).toEqual([]);
});
