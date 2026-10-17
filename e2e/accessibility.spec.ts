import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** WCAG 2.1 AA checks with axe on the main screens, in both themes (LLD-frontend 9). */

/** `ready` is text that appears once the screen's data has loaded. */
const SCREENS = [
  { name: "projects", path: "/", ready: "Malabar Bakes website" },
  { name: "project board", path: "/#/projects/MBW/board", ready: "Design the home page" },
  { name: "project list", path: "/#/projects/MBW/list", ready: "Design the home page" },
  { name: "project settings", path: "/#/projects/MBW/settings", ready: "Archive project…" },
  { name: "settings", path: "/#/settings", ready: "Reset demo data…" },
  { name: "component gallery", path: "/#/dev/ui", ready: "Component gallery" },
];

const THEMES = ["light", "dark"] as const;

for (const theme of THEMES) {
  for (const screen of SCREENS) {
    test(`${screen.name} has no WCAG 2.1 AA violations (${theme} theme)`, async ({ page }) => {
      await page.addInitScript((value) => localStorage.setItem("opentrack.theme", value), theme);
      await page.goto(screen.path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(screen.ready).first()).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();

      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    });
  }
}
