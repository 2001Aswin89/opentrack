import type { Pool } from "../data/client";
import { withWorkspaceTx, type Db } from "../data/tx.ts";

import {
  camel,
  EXPORT_SCHEMA_VERSION,
  EXPORT_TABLES,
  type ExportCounts,
  type ExportSection,
  type TableSpec,
} from "./format.ts";

/**
 * Loads an export into an empty workspace (LLD-backend 4.8, R16). Older `schemaVersion`s are
 * brought up to date first, one version at a time. Ids are kept: every key includes the
 * workspace id, so they cannot collide with another workspace's. Everything happens in one
 * transaction, in batches, and the row counts are checked at the end, so an import either lands
 * whole or not at all. This file imports no path aliases (the command line runs it under plain
 * Node).
 */

/** A problem with the file or the target, said plainly. */
export class ImportError extends Error {}

type Document = Record<string, unknown> & { schemaVersion: number };

/** Upgrades from version n to n + 1, keyed by n. None yet: version 1 is the first. */
const UPGRADES: Record<number, (document: Document) => Document> = {};

export function upgradeExport(
  input: unknown,
  upgrades: Record<number, (document: Document) => Document> = UPGRADES,
  current = EXPORT_SCHEMA_VERSION,
): Document {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new ImportError("The file is not an Plotstead export.");
  }
  let document = input as Document;
  const version = document.schemaVersion;
  if (!Number.isInteger(version) || version < 1) {
    throw new ImportError("The file is not an Plotstead export: it has no schemaVersion.");
  }
  if (version > current) {
    throw new ImportError(
      `The export is schema version ${version}; this version of Plotstead reads up to ${current}. Upgrade Plotstead first.`,
    );
  }
  for (let from = version; from < current; from += 1) {
    const upgrade = upgrades[from];
    if (!upgrade) throw new ImportError(`No upgrade from schema version ${from}.`);
    document = { ...upgrade(document), schemaVersion: from + 1 };
  }
  return document;
}

function rowsOf(document: Document, section: ExportSection): Record<string, unknown>[] {
  const rows = document[section] ?? [];
  if (!Array.isArray(rows) || rows.some((row) => row === null || typeof row !== "object")) {
    throw new ImportError(`${section} must be a list of rows.`);
  }
  return rows as Record<string, unknown>[];
}

export type ImportOptions = {
  pool: Pool;
  workspaceId: string;
  document: unknown;
  /** Rows per insert; defaults to 1000. */
  batchSize?: number;
};

const DEFAULT_BATCH = 1000;

/** Tasks go in without their parent first; parents are set once every task exists. */
const LATER = { task: ["parent_id"] } as Record<string, string[]>;

function value(spec: TableSpec, column: string, row: Record<string, unknown>): unknown {
  const raw = row[camel(column)];
  if (raw === undefined) return null;
  return spec.json?.includes(column) ? JSON.stringify(raw) : raw;
}

async function insertRows(
  db: Db,
  workspaceId: string,
  spec: TableSpec,
  rows: Record<string, unknown>[],
) {
  const later = LATER[spec.table] ?? [];
  const columns = spec.columns.filter((column) => !later.includes(column));
  const params: unknown[] = [workspaceId];
  const tuples = rows.map((row) => {
    const places = columns.map((column) => {
      params.push(value(spec, column, row));
      return `$${params.length}`;
    });
    return `($1, ${places.join(", ")})`;
  });
  await db.query(
    `insert into ${spec.table} (workspace_id, ${columns.join(", ")}) values ${tuples.join(", ")}`,
    params,
  );
}

async function setParents(db: Db, workspaceId: string, rows: Record<string, unknown>[]) {
  const children = rows.filter((row) => row.parentId !== null && row.parentId !== undefined);
  if (children.length === 0) return;
  await db.query(
    `update task set parent_id = v.parent_id
       from (select unnest($2::uuid[]) as id, unnest($3::uuid[]) as parent_id) v
      where task.workspace_id = $1 and task.id = v.id`,
    [workspaceId, children.map((row) => row.id), children.map((row) => row.parentId)],
  );
}

async function assertEmpty(db: Db, workspaceId: string) {
  const { rows } = await db.query(
    `select exists (select 1 from project where workspace_id = $1)
         or exists (select 1 from label where workspace_id = $1) as used`,
    [workspaceId],
  );
  if (rows[0]?.used) {
    throw new ImportError(
      "The workspace already has projects or labels; import needs an empty one.",
    );
  }
}

/** Imports the document and returns how many rows of each kind arrived. */
export async function importWorkspace(options: ImportOptions): Promise<ExportCounts> {
  const document = upgradeExport(options.document);
  const batchSize = options.batchSize ?? DEFAULT_BATCH;
  return withWorkspaceTx(options.pool, options.workspaceId, async (db) => {
    await assertEmpty(db, options.workspaceId);
    // Each is taken on its own: a demo export carries the time zone but no name, so the receiving
    // workspace keeps its own name (S45-02).
    const workspace = document.workspace as { name?: unknown; timezone?: unknown } | undefined;
    const name = typeof workspace?.name === "string" ? workspace.name : null;
    const timezone = typeof workspace?.timezone === "string" ? workspace.timezone : null;
    if (name !== null || timezone !== null) {
      await db.query(
        "update workspace set name = coalesce($2, name), timezone = coalesce($3, timezone), updated_at = now() where id = $1",
        [options.workspaceId, name, timezone],
      );
    }

    const counts = {} as ExportCounts;
    for (const spec of EXPORT_TABLES) {
      const rows = rowsOf(document, spec.section);
      for (let start = 0; start < rows.length; start += batchSize) {
        try {
          await insertRows(db, options.workspaceId, spec, rows.slice(start, start + batchSize));
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          throw new ImportError(`Could not import ${spec.section}: ${reason}`);
        }
      }
      if (spec.table === "task") await setParents(db, options.workspaceId, rows);
      counts[spec.section] = rows.length;
    }

    for (const spec of EXPORT_TABLES) {
      const { rows } = await db.query(
        `select count(*)::int as n from ${spec.table} where workspace_id = $1`,
        [options.workspaceId],
      );
      if (rows[0]?.n !== counts[spec.section]) {
        throw new ImportError(
          `${spec.section}: expected ${counts[spec.section]} rows, found ${rows[0]?.n}.`,
        );
      }
    }
    return counts;
  });
}
