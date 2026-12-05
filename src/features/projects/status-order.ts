import type { ReorderStatusInput } from "@/shared/schemas/status";

/**
 * Where a status lands when it moves to `toIndex` of the list (`ids`, in the current order), as the
 * neighbours the repository's reorder takes (LLD-backend 4.5). Used by dragging and by Move up and
 * Move down (S19-03).
 */
export function neighboursAt(
  ids: readonly string[],
  id: string,
  toIndex: number,
): Required<ReorderStatusInput> {
  const rest = ids.filter((other) => other !== id);
  const index = Math.max(0, Math.min(toIndex, rest.length));
  return { afterId: rest[index - 1] ?? null, beforeId: rest[index] ?? null };
}

/** The list after moving `id` to `toIndex`, for showing a move before it is saved. */
export function moved(ids: readonly string[], id: string, toIndex: number): string[] {
  const rest = ids.filter((other) => other !== id);
  const index = Math.max(0, Math.min(toIndex, rest.length));
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}
