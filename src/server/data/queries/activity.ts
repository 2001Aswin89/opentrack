import type { Activity } from "@/shared/schemas/activity";

import type { Db } from "../tx";

/**
 * Activity queries (LLD-backend 3.2, 4.7). The `type` column repeats `payload.type` so history can
 * be filtered by type; `payload` holds the whole entry as the shared schema defines it.
 */

export async function insertActivity(
  db: Db,
  workspaceId: string,
  entries: Activity[],
): Promise<void> {
  if (entries.length === 0) return;
  await db.query(
    `insert into activity (id, workspace_id, task_id, actor_id, type, payload, created_at)
     select * from unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::text[], $5::text[], $6::jsonb[], $7::timestamptz[])`,
    [
      entries.map((e) => e.id),
      entries.map(() => workspaceId),
      entries.map((e) => e.taskId),
      entries.map((e) => e.actorId),
      entries.map((e) => e.payload.type),
      entries.map((e) => JSON.stringify(e.payload)),
      entries.map((e) => e.createdAt),
    ],
  );
}
