import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/**
 * The app on the server (docs/TEST-PLAN.md S25-01 to S25-03, S58-09, S58-10): the same screens as
 * the demo, with the data in Postgres and a signed-in owner. Runs only with `npm run test:server`,
 * which starts the built server on a fresh database. Not part of `npx playwright test`.
 *
 * The first test sets the new instance up through its screen; the rest sign in first. They run in
 * order, because setup happens once per instance.
 */

test.skip(
  ({ baseURL }) => !baseURL?.includes(":3400"),
  "Run with npm run test:server (it starts the server on a fresh database).",
);
test.describe.configure({ mode: "serial" });

/** The test token scripts/serve-e2e-server.mts gives the server. */
const SETUP_TOKEN = "e2e-setup-token-0001";
const OWNER = {
  name: "Asha Menon",
  email: "owner@example.com",
  password: "a long e2e passphrase",
  workspace: "Malabar Bakes",
};

const audit = async (page: Page) =>
  (
    await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
  ).violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);

/** Audits the page in both themes. */
async function auditBothThemes(page: Page) {
  for (const theme of ["light", "dark"]) {
    await page.evaluate((value) => localStorage.setItem("opentrack.theme", value), theme);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect([theme, await audit(page)]).toEqual([theme, []]);
  }
}

/** Signs the page's browser in, as the owner set up by the first test. */
async function signIn(page: Page) {
  const response = await page.request.post("/api/v1/auth/sign-in", {
    data: { email: OWNER.email, password: OWNER.password },
  });
  expect(response.status()).toBe(204);
}

test("S58-09 a new instance is set up on its screen, and the owner signs out and in", async ({
  page,
}) => {
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Set up OpenTrack" })).toBeVisible();
  await expect(page).toHaveTitle(/^Set up/);
  await auditBothThemes(page);

  await page.getByLabel("Setup token").fill("not-the-token");
  await page.getByLabel("Your name").fill(OWNER.name);
  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByLabel("Workspace name").fill(OWNER.workspace);
  await page.getByRole("button", { name: "Set up and sign in" }).click();
  await expect(page.getByText("That isn't the setup token.", { exact: false })).toBeVisible();

  await page.getByLabel("Setup token").fill(SETUP_TOKEN);
  await page.getByRole("button", { name: "Set up and sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(page.getByText(OWNER.workspace).first()).toBeVisible();

  await page.getByRole("button", { name: "Account and theme" }).click();
  await expect(page.getByText(OWNER.name, { exact: true })).toBeVisible();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await auditBothThemes(page);

  await page.getByLabel("Email").fill(OWNER.email);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  // Within the page: Next.js has an alert region of its own, for announcing route changes.
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    /That email and password don't match/,
  );

  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});

test("S58-10 settings change the password, checking the current one", async ({ page }) => {
  await signIn(page);
  await page.goto("/app/settings");
  const account = page.getByRole("region", { name: "Your account" });
  await expect(account.getByText(`Signed in as ${OWNER.email}.`)).toBeVisible();

  const change = async (current: string, next: string, again = next) => {
    await account.getByLabel("Current password").fill(current);
    await account.getByLabel("New password", { exact: true }).fill(next);
    await account.getByLabel("New password again").fill(again);
    await account.getByRole("button", { name: "Change password" }).click();
  };
  await change(OWNER.password, "a newer passphrase", "a different one");
  await expect(account.getByText("The two new passwords are different.")).toBeVisible();
  await change("not it", "a newer passphrase");
  await expect(account.getByText("That isn't your current password.")).toBeVisible();
  // The form empties once the server has taken the new password.
  const changed = async () => {
    await expect(account.getByLabel("Current password")).toHaveValue("");
    await expect(page.getByText("Password changed.").first()).toBeVisible();
  };
  await change(OWNER.password, "a newer passphrase");
  await changed();
  // The new password signs in; the old one no longer does.
  const signInWith = (password: string) =>
    page.request.post("/api/v1/auth/sign-in", { data: { email: OWNER.email, password } });
  expect((await signInWith(OWNER.password)).status()).toBe(401);
  expect((await signInWith("a newer passphrase")).status()).toBe(204);

  // Back again, for the tests that follow.
  await change("a newer passphrase", OWNER.password);
  await changed();
  expect((await signInWith(OWNER.password)).status()).toBe(204);
});

test("S25-01 the app opens on the server, knows the workspace and the person", async ({ page }) => {
  await signIn(page);
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(page.getByText(OWNER.workspace, { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Account and theme" }).click();
  await expect(page.getByText(OWNER.name, { exact: true })).toBeVisible();
  // The demo's own notes and controls are not here.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Demo: everything you create stays in this browser.")).toHaveCount(0);
  await page.goto("/app/settings");
  await expect(page.getByRole("button", { name: "Reset demo data…" })).toHaveCount(0);
});

test("S25-02 what is created is kept on the server, across a reload and for another browser", async ({
  page,
  browser,
}) => {
  await signIn(page);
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

  const projects = (await (await page.request.get("/api/v1/projects")).json()) as {
    data: { id: string; name: string }[];
  };
  const project = projects.data.find((p) => p.name === "Server check");
  expect(project).toBeDefined();
  const tasks = (await (
    await page.request.get(`/api/v1/tasks?projectId=${project?.id}`)
  ).json()) as {
    data: { title: string; priority: number }[];
  };
  expect(tasks.data).toMatchObject([{ title: "Written to Postgres", priority: 3 }]);

  // Another browser, once signed in, sees the same work.
  const other = await (await browser.newContext()).newPage();
  await signIn(other);
  await other.goto("/app");
  await expect(other.getByRole("link", { name: /Server check/ }).first()).toBeVisible();
});

test("S25-03 editing, moving and deleting work on the server, with Undo", async ({ page }) => {
  await signIn(page);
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
  await signIn(page);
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
  await signIn(page);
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
  await signIn(page);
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
  await signIn(page);
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  expect(await audit(page)).toEqual([]);

  await page.goto("/app/settings");
  await expect(page.getByRole("link", { name: "Download export" })).toBeVisible();
  expect(await audit(page)).toEqual([]);
});

/** The second person, invited by the owner in S61-08. */
const RAVI = { name: "Ravi Kumar", email: "ravi@example.com", password: "ravi's long passphrase" };

const drawerOf = (page: Page) =>
  page
    .getByRole("complementary", { name: /^Task / })
    .or(page.getByRole("dialog", { name: /^Task / }));

test("S61-08 the owner invites someone, assigns them a task, and they comment on it", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto("/app/settings");
  const members = page.getByRole("region", { name: "Members" });
  await members.getByRole("button", { name: "Create invite link" }).click();
  const link = await members.getByRole("textbox", { name: "Invite link" }).inputValue();
  expect(link).toMatch(/\/invite\/[\w-]{43}$/);

  // Another browser, signed in as nobody, opens the link and joins.
  const ravi = await (await browser.newContext()).newPage();
  await ravi.goto(link);
  await expect(ravi.getByRole("heading", { level: 1, name: "Join on OpenTrack" })).toBeVisible();
  await expect(ravi.getByText(`You're invited to ${OWNER.workspace} as member.`)).toBeVisible();
  await ravi.getByLabel("Your name").fill(RAVI.name);
  await ravi.getByLabel("Email").fill(RAVI.email);
  await ravi.getByLabel("Password").fill(RAVI.password);
  await ravi.getByRole("button", { name: `Join ${OWNER.workspace}` }).click();
  await expect(ravi.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();

  await page.reload();
  await expect(members.getByText(RAVI.name)).toBeVisible();

  // The owner gives Ravi a task.
  const project = (await (
    await page.request.post("/api/v1/projects", { data: { name: "Team work", key: "TEAM" } })
  ).json()) as { id: string };
  await page.request.post("/api/v1/tasks", {
    data: { projectId: project.id, title: "Menu photos" },
  });
  await page.goto("/app/projects/TEAM/list?task=TEAM-1");
  await drawerOf(page)
    .getByRole("button", { name: /^Assignee/ })
    .click();
  await page.getByRole("menuitemradio", { name: RAVI.name }).click();
  await expect(
    drawerOf(page).getByRole("button", { name: `Assignee: ${RAVI.name}` }),
  ).toBeVisible();

  // Ravi sees it as theirs and comments.
  await ravi.goto("/app/projects/TEAM/list?task=TEAM-1");
  await expect(drawerOf(ravi).getByRole("button", { name: "Assignee: Me" })).toBeVisible();
  const comments = drawerOf(ravi).getByRole("region", { name: "Comments" });
  await comments.getByLabel("Add a comment").fill("On it today");
  await comments.getByRole("button", { name: "Comment" }).click();
  await expect(comments.getByText("On it today")).toBeVisible();

  // The owner sees whose comment it is.
  await page.reload();
  const ownerComments = drawerOf(page).getByRole("region", { name: "Comments" });
  await expect(ownerComments.getByText("On it today")).toBeVisible();
  await expect(ownerComments.getByText(RAVI.name, { exact: true })).toBeVisible();
});

test("S61-09 a member sees no managing controls; the owner changes roles, removes and revokes", async ({
  page,
  browser,
}) => {
  const ravi = await (await browser.newContext()).newPage();
  const signedIn = await ravi.request.post("/api/v1/auth/sign-in", {
    data: { email: RAVI.email, password: RAVI.password },
  });
  expect(signedIn.status()).toBe(204);

  await ravi.goto("/app");
  await expect(ravi.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(ravi.getByRole("button", { name: "New project" })).toHaveCount(0);
  await ravi.goto("/app/projects/TEAM/list");
  await expect(ravi.getByRole("heading", { level: 1, name: "Team work" })).toBeVisible();
  await expect(ravi.getByRole("link", { name: "Project settings" })).toHaveCount(0);
  await ravi.goto("/app/settings");
  const theirMembers = ravi.getByRole("region", { name: "Members" });
  await expect(theirMembers.getByText(OWNER.name)).toBeVisible();
  await expect(theirMembers.getByRole("button", { name: "Create invite link" })).toHaveCount(0);
  await expect(theirMembers.getByRole("button", { name: /^Remove/ })).toHaveCount(0);
  await expect(ravi.getByRole("link", { name: "Download export" })).toHaveCount(0);

  // The owner: a role change, a link made and revoked, and Ravi removed.
  await signIn(page);
  await page.goto("/app/settings");
  const members = page.getByRole("region", { name: "Members" });
  await members.getByRole("button", { name: `Role of ${RAVI.name}: Member` }).click();
  await page.getByRole("menuitemradio", { name: "Admin" }).click();
  await expect(page.getByText(`${RAVI.name} is now Admin.`).first()).toBeVisible();

  await members.getByRole("button", { name: "Create invite link" }).click();
  const link = await members.getByRole("textbox", { name: "Invite link" }).inputValue();
  await members
    .getByRole("list", { name: "Open invite links" })
    .getByRole("button", { name: "Revoke" })
    .click();
  await expect(members.getByText("No open invite links.")).toBeVisible();
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto(link);
  await expect(
    stranger.getByRole("heading", { level: 1, name: "This invite link doesn't work" }),
  ).toBeVisible();

  await members.getByRole("button", { name: `Remove ${RAVI.name}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(`${RAVI.name} was removed.`).first()).toBeVisible();
  await ravi.goto("/app");
  await expect(ravi.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
});

test("S61-09 Members and the join page have no WCAG 2.1 AA violations", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.goto("/app/settings");
  const members = page.getByRole("region", { name: "Members" });
  await members.getByRole("button", { name: "Create invite link" }).click();
  const link = await members.getByRole("textbox", { name: "Invite link" }).inputValue();
  await auditBothThemes(page);

  const someone = await (await browser.newContext()).newPage();
  await someone.goto(link);
  await expect(someone.getByRole("heading", { level: 1, name: "Join on OpenTrack" })).toBeVisible();
  await auditBothThemes(someone);
});
