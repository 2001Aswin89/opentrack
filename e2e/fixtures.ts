import type { Page } from "@playwright/test";
import { generateNKeysBetween } from "fractional-indexing";

/** Saved demo data for tests that need more than the sample projects. */

const STORAGE_KEY = "plotstead.demo.v1";
const id = (prefix: number, n: number) =>
  `${String(prefix).padStart(8, "0")}-0000-7000-8000-${String(n).padStart(12, "0")}`;

/** One project ("BIG") whose Backlog holds `count` tasks, numbered BIG-1 to BIG-count. */
export function bigProjectData(count: number) {
  const now = "2026-10-01T10:00:00.000Z";
  const projectId = id(9, 1);
  const statusNames = [
    ["Backlog", "todo"],
    ["To do", "todo"],
    ["In progress", "active"],
    ["Done", "done"],
  ] as const;
  const statusKeys = generateNKeysBetween(null, null, statusNames.length);
  const statuses = statusNames.map(([name, category], i) => ({
    id: id(8, i + 1),
    projectId,
    name,
    category,
    position: statusKeys[i],
    version: 1,
  }));
  const positions = generateNKeysBetween(null, null, count);
  const tasks = positions.map((position, i) => ({
    id: id(7, i + 1),
    projectId,
    number: i + 1,
    title: `Bulk task ${String(i + 1).padStart(3, "0")}`,
    description: "",
    statusId: statuses[0]!.id,
    priority: 0,
    assigneeId: null,
    parentId: null,
    dueDate: null,
    position,
    labelIds: [],
    textVersion: 1,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    deletedAt: null,
  }));
  return {
    schemaVersion: 2,
    projects: [
      {
        id: projectId,
        key: "BIG",
        name: "Bulk import",
        description: "",
        color: "teal",
        archivedAt: null,
        version: 1,
        createdAt: now,
        updatedAt: now,
      },
    ],
    statuses,
    tasks,
    labels: [],
    activity: [],
  };
}

/** Stores demo data before the app starts, once per page (a reload keeps later changes). */
export async function useDemoData(page: Page, data: unknown) {
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem("test-data-loaded")) {
        localStorage.setItem(key, value);
        sessionStorage.setItem("test-data-loaded", "1");
      }
    },
    [STORAGE_KEY, JSON.stringify(data)] as const,
  );
}

/**
 * After a keyboard pick-up on the board, dnd-kit starts listening for the arrow keys on the next
 * timer tick. People never press that fast; tests wait one tick so the next key is not lost.
 */
export async function afterPickUp(page: Page) {
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
}
