import { expect, test, type Page } from "@playwright/test";

import { afterPickUp } from "./fixtures";

/** M1.5 step 1: keyboard polish (docs/TEST-PLAN.md, S9-01 to S9-07). */

const sheet = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });
/**
 * A dialog is ready for keys once focus is inside it: the browser can paint it before its effects
 * (which add the Escape handler and move focus in) have run, which a slow CI runner shows.
 */
const ready = (dialog: ReturnType<typeof sheet>) =>
  expect.poll(() => dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
const taskLink = (page: Page, key: string) => page.locator(`[data-task-link="${key}"]`);
const focusedTask = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute("data-task-link") ?? null);

async function turnShortcutsOff(page: Page) {
  await page.goto("./#/settings");
  await page.getByLabel("Use single-key shortcuts").uncheck();
}

test("S9-01 ? lists the shortcuts; Escape closes it and focus goes back", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await taskLink(page, "MBW-8").focus();
  await page.keyboard.press("?");
  await expect(sheet(page)).toBeVisible();
  for (const group of [
    "Anywhere",
    "In a list or on a board",
    "Moving a card on the board",
    "In an open task",
  ]) {
    await expect(sheet(page).getByRole("heading", { name: group })).toBeVisible();
  }
  await expect(sheet(page).getByText("Next task")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
  expect(await focusedTask(page)).toBe("MBW-8");
});

test("S9-02 the list opens from the account menu and Settings, and says when shortcuts are off", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/list");
  const account = page.getByRole("button", { name: "Account and theme" });
  await account.click();
  await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click();
  await ready(sheet(page));
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();

  await turnShortcutsOff(page);
  const showAll = page.getByRole("button", { name: "Show all shortcuts" });
  await showAll.click();
  await expect(sheet(page).getByText(/^Single-key shortcuts are off/)).toBeVisible();
  await ready(sheet(page));
  await page.keyboard.press("Escape");
  await expect(showAll).toBeFocused();

  // Off: ? does nothing. Turning them on from the list works at once.
  await page.keyboard.press("?");
  await expect(sheet(page)).toBeHidden();
  await showAll.click();
  await sheet(page).getByRole("button", { name: "Turn them on" }).click();
  await expect(sheet(page).getByText(/^Single-key shortcuts are off/)).toBeHidden();
  await page.keyboard.press("Escape");
  // Until it has faded out, keys land in the closing list and ? is ignored, and the check below
  // would be looking at the old list rather than a new one.
  await expect(sheet(page)).toBeHidden();
  await page.keyboard.press("?");
  await expect(sheet(page)).toBeVisible();
});

test("S9-03 ?, j and k type into fields instead of acting", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  await search.click();
  await page.keyboard.type("?jk");
  await expect(search).toHaveValue("?jk");
  await expect(sheet(page)).toBeHidden();
  expect(await focusedTask(page)).toBeNull();
});

test("S9-04 Down and Up move between tasks in the list, across groups", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await taskLink(page, "MBW-8").focus();
  await page.keyboard.press("ArrowDown");
  expect(await focusedTask(page)).toBe("MBW-9");
  await page.keyboard.press("ArrowDown");
  expect(await focusedTask(page)).toBe("MBW-5");
  await page.keyboard.press("ArrowUp");
  expect(await focusedTask(page)).toBe("MBW-9");
  // The page did not scroll instead.
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  expect(await focusedTask(page)).toBe("MBW-8");

  // A collapsed group is skipped.
  await page.getByRole("button", { name: /^To do\b/, expanded: true }).click();
  await taskLink(page, "MBW-9").focus();
  await page.keyboard.press("ArrowDown");
  expect(await focusedTask(page)).toBe("MBW-1");
});

test("S9-05 on the board, arrows move between cards and columns, or move a picked-up card", async ({
  page,
}) => {
  await page.goto("./#/projects/MBW/board");
  await taskLink(page, "MBW-5").focus();
  await page.keyboard.press("ArrowDown");
  expect(await focusedTask(page)).toBe("MBW-6");
  await page.keyboard.press("ArrowRight");
  // In progress has one card: the nearest row.
  expect(await focusedTask(page)).toBe("MBW-1");
  await page.keyboard.press("ArrowRight");
  expect(await focusedTask(page)).toBe("MBW-10");
  await page.keyboard.press("ArrowRight");
  expect(await focusedTask(page)).toBe("MBW-10");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  expect(await focusedTask(page)).toBe("MBW-5");
  await page.keyboard.press("ArrowLeft");
  expect(await focusedTask(page)).toBe("MBW-8");

  // Picked up, the arrows move the card.
  await page.keyboard.press("Space");
  await expect(page.getByText(/^Picked up MBW-8 in Backlog/)).toBeAttached();
  await afterPickUp(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/^MBW-8 is over To do/)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(page.getByText(/^Move cancelled\. MBW-8 is back where it was\.$/)).toBeAttached();
});

test("S9-05 Left and Right skip a column with no cards", async ({ page }) => {
  await page.goto("./#/projects/MBW/board");
  await page.getByRole("button", { name: "More actions for MBW-1", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Done" }).click();
  await expect(
    page.getByRole("region", { name: /^In progress\b/ }).locator("[data-task-link]"),
  ).toHaveCount(0);
  await taskLink(page, "MBW-5").focus();
  await page.keyboard.press("ArrowRight");
  expect(await focusedTask(page)).not.toBe("MBW-5");
  expect(
    await page
      .getByRole("region", { name: /^Done\b/ })
      .evaluate((column) => column.contains(document.activeElement)),
  ).toBe(true);
});

test("S9-06 j and k move like Down and Up and start at the first task", async ({ page }) => {
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("j");
  expect(await focusedTask(page)).toBe("MBW-8");
  await page.keyboard.press("j");
  expect(await focusedTask(page)).toBe("MBW-9");
  await page.keyboard.press("k");
  expect(await focusedTask(page)).toBe("MBW-8");

  await page.goto("./#/projects/MBW/board");
  // The board loads when first opened; its keys work once it shows.
  await expect(page.getByRole("link", { name: /^MBW-8,/ })).toBeVisible();
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("j");
  expect(await focusedTask(page)).toBe("MBW-8");

  await turnShortcutsOff(page);
  await page.goto("./#/projects/MBW/list");
  await page.getByRole("heading", { level: 1 }).click();
  await page.keyboard.press("j");
  expect(await focusedTask(page)).toBeNull();
});

test("S9-07 project settings ask before leaving with unsaved edits", async ({ page }) => {
  await page.goto("./#/projects/MBW/settings");
  const name = page.getByLabel("Project name");
  await expect(name).toHaveValue("Malabar Bakes website");
  const allProjects = page.getByRole("navigation", { name: "Main" }).getByRole("link", {
    name: "All projects",
  });

  // No edits: no question.
  await allProjects.click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();

  await page.goto("./#/projects/MBW/settings");
  await name.fill("Malabar Bakes shop");
  await allProjects.click();
  const ask = page.getByRole("alertdialog", { name: "Leave without saving?" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: "Stay" }).click();
  await expect(name).toHaveValue("Malabar Bakes shop");
  // Focus goes back to the link that asked to leave.
  await expect(allProjects).toBeFocused();

  // Closing the tab gets the browser's question.
  const question = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true }).catch(() => undefined);
  const dialog = await question;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();

  await allProjects.click();
  await ask.getByRole("button", { name: "Leave without saving" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: /Malabar Bakes website/ }),
  ).toBeVisible();

  // After saving: no question.
  await page.goto("./#/projects/MBW/settings");
  await name.fill("Malabar Bakes shop");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/saved/i).first()).toBeVisible();
  await allProjects.click();
  await expect(page.getByRole("heading", { level: 1, name: "Projects" })).toBeVisible();
});
