import type { Pool } from "../data/client";

import {
  camel,
  EXPORT_SCHEMA_VERSION,
  EXPORT_TABLES,
  type ExportCounts,
  type TableSpec,
} from "./format.ts";

/**
 * Writes a workspace as the export document (LLD-backend 4.8), as a sequence of text chunks, so
 * neither the HTTP response nor the command line builds the whole document in memory. It reads
 * one consistent snapshot (a read-only `REPEATABLE READ` transaction) in keyset batches. Stopping
 * early (`return()` on the iterator, as a cancelled download does) ends the transaction. This file
 * imports no path aliases (the command line runs it under plain Node).
 */

export type ExportOptions = {
  pool: Pool;
  workspaceId: string;
  now: () => Date;
  appVersion: string;
  /** Rows per query; defaults to 500. */
  batchSize?: number;
  /** Told how many rows each section had, once the document is complete. */
  onDone?: (counts: ExportCounts) => void;
};

const DEFAULT_BATCH = 500;

function selectBatch(spec: TableSpec, after: unknown[] | null, limit: number) {
  const columns = spec.columns.map((column) =>
    spec.asText?.includes(column) ? `${column}::text as ${column}` : column,
  );
  const key = spec.key.join(", ");
  const params: unknown[] = [];
  const where = ["workspace_id = $1"];
  if (after) {
    const places = after.map((_, index) => `$${index + 3}`).join(", ");
    where.push(`(${key}) > (${places})`);
    params.push(...after);
  }
  return {
    text: `select ${columns.join(", ")} from ${spec.table} where ${where.join(" and ")} order by ${key} limit $2`,
    params: (workspaceId: string) => [workspaceId, limit, ...params],
  };
}

const toJson = (spec: TableSpec, row: Record<string, unknown>) =>
  JSON.stringify(Object.fromEntries(spec.columns.map((column) => [camel(column), row[column]])));

export async function* exportWorkspace(options: ExportOptions): AsyncGenerator<string> {
  const limit = options.batchSize ?? DEFAULT_BATCH;
  const db = await options.pool.connect();
  let committed = false;
  try {
    await db.query("begin isolation level repeatable read read only");
    await db.query("select set_config('app.workspace_id', $1, true)", [options.workspaceId]);
    const { rows } = await db.query(
      "select id, name, slug::text as slug, timezone from workspace where id = $1",
      [options.workspaceId],
    );
    const workspace = rows[0];
    if (!workspace) throw new Error(`No workspace ${options.workspaceId}.`);

    const header = {
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt: options.now().toISOString(),
      app: { version: options.appVersion },
      workspace,
      members: [],
    };
    yield JSON.stringify(header).slice(0, -1);

    const counts = {} as ExportCounts;
    for (const spec of EXPORT_TABLES) {
      yield `,${JSON.stringify(spec.section)}:[`;
      counts[spec.section] = 0;
      let after: unknown[] | null = null;
      for (;;) {
        const query = selectBatch(spec, after, limit);
        const batch = await db.query(query.text, query.params(options.workspaceId));
        if (batch.rows.length === 0) break;
        const prefix = counts[spec.section] === 0 ? "" : ",";
        yield prefix + batch.rows.map((row) => toJson(spec, row)).join(",");
        counts[spec.section] += batch.rows.length;
        if (batch.rows.length < limit) break;
        const last = batch.rows[batch.rows.length - 1] as Record<string, unknown>;
        after = spec.key.map((column) => last[column]);
      }
      yield "]";
    }
    yield "}\n";
    await db.query("commit");
    committed = true;
    options.onDone?.(counts);
  } finally {
    // Read only, so ending early with a rollback loses nothing.
    if (!committed) await db.query("rollback").catch(() => undefined);
    db.release();
  }
}
