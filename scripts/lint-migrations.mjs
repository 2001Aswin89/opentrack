#!/usr/bin/env node
/**
 * Migration lint (HLD 7, LLD-backend 3.5). Migrations only move forward and run at start on
 * people's own servers, so a statement that removes data or breaks the running version must be a
 * deliberate decision: it fails this check unless the file says, in a comment, why it is safe:
 *
 *   -- destructive: reviewed (the column has been unused since 0007; backups taken by upgrade)
 *
 * Also checked: files are numbered `NNNN_name.sql` without gaps or repeats, since the runner applies
 * them in that order and records them by name.
 *
 * Usage: node scripts/lint-migrations.mjs [dir]   (default: migrations)
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DESTRUCTIVE = [
  [/\bdrop\s+(table|column|schema|view|materialized\s+view|type|function|extension)\b/i, "drops"],
  [/\balter\s+table\b[^;]*\bdrop\b/i, "drops part of a table"],
  [/\balter\s+table\b[^;]*\brename\b/i, "renames, which breaks the running version"],
  [/\balter\s+table\b[^;]*\balter\s+column\b[^;]*\btype\b/i, "changes a column type"],
  [/\balter\s+table\b[^;]*\bset\s+not\s+null\b/i, "makes a column required"],
  [/\btruncate\b/i, "empties a table"],
  [/\bdelete\s+from\b/i, "deletes rows"],
  [/\bupdate\s+\w+\s+set\b/i, "rewrites rows"],
];
const REVIEWED = /^\s*--\s*destructive:\s*reviewed\b.*\S/im;
const NAME = /^(\d{4})_[a-z0-9_]+\.sql$/;

/** The SQL without comments, so a comment mentioning "drop" is not a drop. */
const stripComments = (sql) => sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");

/** Problems with one migration's text, as messages. */
export function lintMigration(name, sql) {
  if (REVIEWED.test(sql)) return [];
  const code = stripComments(sql);
  return DESTRUCTIVE.filter(([pattern]) => pattern.test(code)).map(
    ([, what]) =>
      `${name}: ${what}. If that is intended, add a comment "-- destructive: reviewed (why it is safe)".`,
  );
}

/** Problems with the list of file names: the pattern, and numbers 0001, 0002, ... in order. */
export function lintNames(names) {
  const problems = [];
  const numbered = [];
  for (const name of names) {
    const match = NAME.exec(name);
    if (!match) problems.push(`${name}: name it NNNN_words.sql, such as 0004_task_comments.sql.`);
    else numbered.push(Number(match[1]));
  }
  numbered.sort((a, b) => a - b);
  numbered.forEach((number, index) => {
    if (number !== index + 1) {
      problems.push(
        `Migration numbers must run 0001, 0002, ... without gaps or repeats; found ${String(number).padStart(4, "0")} at place ${index + 1}.`,
      );
    }
  });
  return [...new Set(problems)];
}

export function lintDirectory(dir) {
  const names = readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  return [
    ...lintNames(names),
    ...names.flatMap((name) => lintMigration(name, readFileSync(join(dir, name), "utf8"))),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? "migrations";
  const problems = lintDirectory(dir);
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  console.log(
    `Migration lint passed: ${readdirSync(dir).filter((n) => n.endsWith(".sql")).length} migrations.`,
  );
}
