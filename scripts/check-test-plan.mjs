#!/usr/bin/env node
/**
 * Test-plan guard (docs/TEST-PLAN.md section 1). Checks that the plan and the tests agree:
 *
 * - every scenario marked "covered" has at least one test that carries its ID in its name
 *   (or, for M0 guards, a script that names it), unless the status says "manual";
 * - every scenario ID used in a test exists in the plan.
 *
 * Gaps are listed but do not fail the check; a step is finished only when its list has none.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const PLAN = join(ROOT, "docs", "TEST-PLAN.md");
const ID_PATTERN = /\b(?:S\d+-\d{2}|L-\d{2})\b/g;
const TEST_FILE = /(?:\.test\.[cm]?[jt]sx?|\.spec\.[jt]s)$/;

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

/** Scenario rows: | ID | scenario | level | status | (status is absent for planned steps). */
const scenarios = new Map();
for (const line of readFileSync(PLAN, "utf8").split(/\r?\n/)) {
  const cells = line.split("|").map((cell) => cell.trim());
  const id = cells[1];
  if (!id || !/^(?:S\d+-\d{2}|L-\d{2})$/.test(id)) continue;
  scenarios.set(id, { status: cells.length > 5 ? cells[4] : "", line: line.trim() });
}

const sources = [
  ...walk(join(ROOT, "e2e")),
  ...[...walk(join(ROOT, "src"))].filter((path) => TEST_FILE.test(path)),
  ...walk(join(ROOT, "scripts")),
].filter((path) => !path.endsWith("check-test-plan.mjs"));

const usedIn = new Map();
for (const path of sources) {
  for (const id of readFileSync(path, "utf8").match(ID_PATTERN) ?? []) {
    if (!usedIn.has(id)) usedIn.set(id, new Set());
    usedIn.get(id).add(relative(ROOT, path));
  }
}

const problems = [];
const gaps = [];
for (const [id, { status }] of scenarios) {
  if (/gap/i.test(status)) gaps.push(`${id}: ${status}`);
  else if (/covered/i.test(status) && !/manual/i.test(status) && !usedIn.has(id)) {
    problems.push(`${id} is marked covered, but no test names it`);
  }
}
for (const [id, files] of usedIn) {
  if (!scenarios.has(id))
    problems.push(`${id} is used in ${[...files].join(", ")} but not in the plan`);
}

const covered = [...scenarios.values()].filter(
  (s) => /covered/i.test(s.status) && !/gap/i.test(s.status),
).length;
const planned = [...scenarios.values()].filter((s) => s.status === "").length;
console.log(
  `Test plan: ${scenarios.size} scenarios, ${covered} covered, ${gaps.length} gaps, ${planned} planned.`,
);
for (const gap of gaps) console.log(`  gap  ${gap}`);

if (problems.length > 0) {
  console.error(`\nTest plan check failed:\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
