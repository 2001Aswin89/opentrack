import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

/** Exploratory round 2 (docs/TEST-PLAN.md S45-03): the demo's data as an export file. */

test("S45-03 Download export in the demo saves the demo's data as an export", async ({ page }) => {
  await page.goto("./#/settings");
  const section = page.getByRole("region", { name: "Your data" });
  await expect(section.getByText(/Load it into your own Plotstead/)).toBeVisible();
  const downloading = page.waitForEvent("download");
  await section.getByRole("button", { name: "Download export" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^plotstead-export-\d{4}-\d{2}-\d{2}\.json$/);
  const document = JSON.parse(await readFile((await download.path())!, "utf8")) as {
    schemaVersion: number;
    workspace: Record<string, unknown>;
    projects: { key: string }[];
    tasks: unknown[];
  };
  expect(document.schemaVersion).toBe(1);
  expect(document.workspace).not.toHaveProperty("name");
  expect(document.projects.map((project) => project.key).sort()).toEqual(["ATL", "GST", "MBW"]);
  expect(document.tasks.length).toBeGreaterThan(10);
});
