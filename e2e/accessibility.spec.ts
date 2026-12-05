import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { bigProjectData, useDemoData } from "./fixtures";

/** WCAG 2.1 AA checks with axe on the main screens, in both themes (LLD-frontend 9). */

/**
 * `ready` is text that appears once the screen's data has loaded. `empty` swaps in one project
 * with no tasks; `phone` uses a phone-sized screen.
 */
const SCREENS: {
  id: string;
  name: string;
  path: string;
  ready: string;
  empty?: boolean;
  phone?: boolean;
}[] = [
  { id: "S1-19", name: "projects", path: "./", ready: "Malabar Bakes website" },
  {
    id: "S2-23",
    name: "project board",
    path: "./#/projects/MBW/board",
    ready: "Design the home page",
  },
  {
    id: "S2-23",
    name: "project list",
    path: "./#/projects/MBW/list",
    ready: "Design the home page",
  },
  {
    id: "S3-19",
    name: "project settings",
    path: "./#/projects/MBW/settings",
    ready: "Archive project…",
  },
  { id: "S3-19", name: "settings", path: "./#/settings", ready: "Reset demo data…" },
  {
    id: "S4-24",
    name: "task drawer beside the list",
    path: "./#/projects/MBW/list?task=MBW-1",
    ready: "Subtasks",
  },
  {
    id: "S1-19",
    name: "component gallery",
    path: "./#/dev/ui",
    ready: "Every component in every state.",
  },
  // The full sweep of step 7: empty, not-found, no-match and error states, and phone layouts.
  { id: "S7-02", name: "page not found", path: "./#/nowhere", ready: "Go to projects" },
  { id: "S7-02", name: "project not found", path: "./#/projects/NOPE", ready: "Project not found" },
  {
    id: "S7-02",
    name: "task not found",
    path: "./#/projects/MBW/list?task=MBW-999",
    ready: "Task not found",
  },
  {
    id: "S7-02",
    name: "empty project list",
    path: "./#/projects/BIG/list",
    ready: "No tasks yet",
    empty: true,
  },
  {
    id: "S7-02",
    name: "empty project board",
    path: "./#/projects/BIG/board",
    ready: "No tasks",
    empty: true,
  },
  {
    id: "S7-02",
    name: "no matching tasks",
    path: "./#/projects/MBW/list?q=zzzz",
    ready: "No tasks match",
  },
  {
    id: "S7-02",
    name: "projects that failed to load",
    path: "./?failRate=1#/",
    ready: "Something went wrong",
  },
  {
    id: "S7-02",
    name: "a project that failed to load",
    path: "./?failRate=1#/projects/MBW/list",
    ready: "Something went wrong",
  },
  {
    id: "S7-02",
    name: "phone board with the column switcher",
    path: "./#/projects/MBW/board",
    ready: "Update the Google Business profile",
    phone: true,
  },
  {
    id: "S7-02",
    name: "phone list with the quick-add bar",
    path: "./#/projects/MBW/list",
    ready: "Design the home page",
    phone: true,
  },
];

const THEMES = ["light", "dark"] as const;

for (const theme of THEMES) {
  for (const screen of SCREENS) {
    test(`${screen.id} ${screen.name} has no WCAG 2.1 AA violations (${theme} theme)`, async ({
      page,
    }) => {
      if (screen.empty) await useDemoData(page, bigProjectData(0));
      if (screen.phone) await page.setViewportSize({ width: 375, height: 812 });
      await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
      await page.goto(screen.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // Failed loads are retried twice before the error shows.
      await expect(page.getByText(screen.ready).filter({ visible: true }).first()).toBeVisible({
        timeout: 15_000,
      });

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();

      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    });
  }
}

/** Dialogs and menus are checked while open (S3-20). */
const OPEN_STATES: {
  id: string;
  name: string;
  path: string;
  phone?: boolean;
  open: (page: Page) => Promise<void>;
}[] = [
  {
    id: "S3-20",
    name: "New project dialog",
    path: "./",
    open: (page) => page.getByRole("button", { name: "New project" }).first().click(),
  },
  {
    id: "S3-20",
    name: "template dialog",
    path: "./",
    open: (page) => page.getByRole("button", { name: "Start from a template" }).first().click(),
  },
  {
    id: "S3-20",
    name: "user menu",
    path: "./",
    open: (page) => page.getByRole("button", { name: "Account and theme" }).click(),
  },
  {
    id: "S3-20",
    name: "phone menu",
    path: "./",
    phone: true,
    open: (page) => page.getByRole("button", { name: "Open menu" }).click(),
  },
  {
    id: "S3-20",
    name: "archive confirmation",
    path: "./#/projects/MBW/settings",
    open: (page) => page.getByRole("button", { name: "Archive project…" }).click(),
  },
  {
    id: "S4-24",
    name: "task drawer over the list",
    path: "./#/projects/MBW/list?task=MBW-1",
    phone: true,
    open: (page) => page.getByLabel("Task title").waitFor(),
  },
  {
    id: "S4-24",
    name: "status menu in a list row",
    path: "./#/projects/MBW/list",
    open: (page) => page.getByRole("button", { name: /^Status of MBW-1:/ }).click(),
  },
  {
    id: "S5-14",
    name: "priority filter menu",
    path: "./#/projects/MBW/list",
    open: (page) =>
      page
        .getByRole("search", { name: "Filter tasks" })
        .getByRole("button", { name: "Priority" })
        .click(),
  },
  {
    id: "S5-14",
    name: "quick add in a group",
    path: "./#/projects/MBW/list?priority=4",
    open: async (page) => {
      await page.getByRole("button", { name: "Add a task to To do" }).click();
      await page.getByRole("textbox", { name: "Add a task to To do" }).first().fill("Draft");
      // A menu stands in for the dialog the generic check waits for.
      await page
        .getByRole("search", { name: "Filter tasks" })
        .getByRole("button", { name: /^Due date/ })
        .click();
    },
  },
  {
    id: "S7-02",
    name: "delete task confirmation",
    path: "./#/projects/MBW/list?task=MBW-1",
    open: (page) => page.getByRole("button", { name: "Delete task…" }).click(),
  },
  {
    id: "S7-02",
    name: "reset demo data confirmation",
    path: "./#/settings",
    open: (page) => page.getByRole("button", { name: "Reset demo data…" }).click(),
  },
  {
    id: "S7-02",
    name: "card Move menu",
    path: "./#/projects/MBW/board",
    open: (page) =>
      page.getByRole("button", { name: "More actions for MBW-1", exact: true }).click(),
  },
  {
    id: "S7-02",
    name: "due date filter menu on the board",
    path: "./#/projects/MBW/board",
    open: (page) =>
      page
        .getByRole("search", { name: "Filter tasks" })
        .getByRole("button", { name: /^Due date/ })
        .click(),
  },
  {
    id: "S7-02",
    name: "new project dialog on a phone",
    path: "./",
    phone: true,
    open: (page) => page.getByRole("button", { name: "New project" }).first().click(),
  },
  {
    id: "S10-02",
    name: "command palette",
    path: "./#/projects/MBW/list",
    open: async (page) => {
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("combobox").fill("se");
    },
  },
  {
    id: "S7-02",
    name: "keyboard shortcuts list",
    path: "./#/projects/MBW/list",
    open: async (page) => {
      await page.locator('[data-task-link="MBW-8"]').focus();
      await page.keyboard.press("?");
    },
  },
  {
    id: "S7-02",
    name: "leave without saving question",
    path: "./#/projects/MBW/settings",
    open: async (page) => {
      await page.getByLabel("Project name").fill("Malabar Bakes shop");
      await page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "All projects" })
        .click();
    },
  },
  {
    id: "S4-24",
    name: "label picker in the drawer",
    path: "./#/projects/MBW/list?task=MBW-1",
    open: (page) => page.getByRole("button", { name: /^Labels:/ }).click(),
  },
];

for (const theme of THEMES) {
  for (const state of OPEN_STATES) {
    test(`${state.id} the open ${state.name} has no WCAG 2.1 AA violations (${theme} theme)`, async ({
      page,
    }) => {
      if (state.phone) await page.setViewportSize({ width: 375, height: 812 });
      await page.addInitScript((value) => localStorage.setItem("plotstead.theme", value), theme);
      await page.goto(state.path);
      // The page's heading element (an open modal hides it from the accessibility tree).
      await expect(page.locator("main h1")).toBeVisible();
      await state.open(page);
      await expect(
        page.getByRole("dialog").or(page.getByRole("alertdialog")).or(page.getByRole("menu")),
      ).toBeVisible();
      // Let the opening animation finish, so colours are final.
      await page.waitForTimeout(300);

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    });
  }
}
