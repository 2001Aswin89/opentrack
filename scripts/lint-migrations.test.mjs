import { describe, expect, it } from "vitest";

import { lintDirectory, lintMigration, lintNames } from "./lint-migrations.mjs";

/** The migration lint (docs/TEST-PLAN.md S33-01 to S33-03). */

describe("S33-01 destructive statements need a review note", () => {
  it("flags drops, renames, type changes, required columns and bulk changes", () => {
    const cases = [
      "drop table task;",
      "alter table task drop column title;",
      "alter table task rename column title to name;",
      "alter table task alter column priority type integer;",
      "alter table task alter column due_date set not null;",
      "truncate activity;",
      "delete from activity where true;",
      "update task set priority = 0;",
      "DROP INDEX x; DROP TYPE kind;",
    ];
    for (const sql of cases) {
      expect(lintMigration("0009_x.sql", sql), sql).not.toEqual([]);
    }
    expect(lintMigration("0009_x.sql", "drop table task;")[0]).toMatch(
      /^0009_x\.sql: drops\. If that is intended, add a comment "-- destructive: reviewed/,
    );
  });

  it("lets additions through, and words in comments", () => {
    for (const sql of [
      "create table comment (id uuid primary key);",
      "alter table task add column estimate integer;",
      "create index task_deleted_idx on task (deleted_at);",
      "-- we never drop table task here\nalter table task add column x int;",
    ]) {
      expect(lintMigration("0009_x.sql", sql), sql).toEqual([]);
    }
  });

  it("accepts a destructive file that says why it is safe, but not an empty reason", () => {
    expect(
      lintMigration("0009_x.sql", "-- destructive: reviewed (unused since 0007)\ndrop table old;"),
    ).toEqual([]);
    expect(lintMigration("0009_x.sql", "-- destructive: reviewed\ndrop table old;")).not.toEqual(
      [],
    );
  });
});

describe("S33-02 migration names", () => {
  it("must be numbered in order, without gaps or repeats", () => {
    expect(lintNames(["0001_a.sql", "0002_b.sql"])).toEqual([]);
    expect(lintNames(["0001_a.sql", "0003_c.sql"])).toHaveLength(1);
    expect(lintNames(["0001_a.sql", "0001_b.sql"])).toHaveLength(1);
    expect(lintNames(["1_a.sql"])[0]).toMatch(/name it NNNN_words\.sql/);
  });
});

describe("S33-03 the project's migrations pass", () => {
  it("has nothing to report", () => {
    expect(lintDirectory("migrations")).toEqual([]);
  });
});
