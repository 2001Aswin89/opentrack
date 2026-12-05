/**
 * Board move logic as pure functions (LLD-frontend 6.3), so placement, optimistic display and
 * ordering are unit-tested apart from the drag library.
 */

/** Task ids per status id, in the order shown. */
export type ColumnIds = Record<string, string[]>;

export type Placement = {
  statusId: string;
  /** The card above the drop (null at the top). */
  afterId: string | null;
  /** The card below the drop (null at the bottom). */
  beforeId: string | null;
  /** Dropped where it already was: no request is needed. */
  noop: boolean;
};

export function findColumn(columns: ColumnIds, taskId: string): string | undefined {
  return Object.keys(columns).find((statusId) => columns[statusId]?.includes(taskId));
}

/**
 * Where a card lands when dropped at `index` of `toStatusId` (the index counts the target column
 * without the card itself). Neighbours come from the cards currently loaded.
 */
export function placementOf(
  columns: ColumnIds,
  taskId: string,
  toStatusId: string,
  index: number,
): Placement {
  const fromStatusId = findColumn(columns, taskId);
  const fromIndex = fromStatusId ? (columns[fromStatusId] ?? []).indexOf(taskId) : -1;
  const target = (columns[toStatusId] ?? []).filter((id) => id !== taskId);
  const at = Math.max(0, Math.min(index, target.length));
  return {
    statusId: toStatusId,
    afterId: target[at - 1] ?? null,
    beforeId: target[at] ?? null,
    noop: fromStatusId === toStatusId && fromIndex === at,
  };
}

/**
 * Where a dropped card ends in its column: over another card of that column, it takes that card's
 * place (the sortable's arrayMove); over the column itself, it stays where the preview put it.
 */
export function dropIndex(column: readonly string[], taskId: string, overId: string): number {
  const overIndex = column.indexOf(overId);
  return overId !== taskId && overIndex >= 0 ? overIndex : column.indexOf(taskId);
}

export type PendingMove = { taskId: string; toStatusId: string; index: number };

type Card = { id: string; statusId: string };

/**
 * The columns as they should look with moves that are still saving applied on top, so a card
 * stays where it was dropped until the server confirms (optimistic overlay). Counts follow.
 */
export function applyMoves<T extends Card>(
  columns: Record<string, T[]>,
  counts: Record<string, number>,
  moves: readonly PendingMove[],
): { columns: Record<string, T[]>; counts: Record<string, number> } {
  const next: Record<string, T[]> = Object.fromEntries(
    Object.entries(columns).map(([statusId, cards]) => [statusId, [...cards]]),
  );
  const nextCounts = { ...counts };
  for (const move of moves) {
    const from = Object.keys(next).find((statusId) =>
      next[statusId]?.some((card) => card.id === move.taskId),
    );
    if (!from || !next[move.toStatusId]) continue;
    const source = next[from] ?? [];
    const card = source.find((c) => c.id === move.taskId);
    if (!card) continue;
    next[from] = source.filter((c) => c.id !== move.taskId);
    const target = next[move.toStatusId] ?? [];
    const at = Math.max(0, Math.min(move.index, target.length));
    next[move.toStatusId] = [
      ...target.slice(0, at),
      { ...card, statusId: move.toStatusId },
      ...target.slice(at),
    ];
    if (from !== move.toStatusId) {
      nextCounts[from] = Math.max(0, (nextCounts[from] ?? 1) - 1);
      nextCounts[move.toStatusId] = (nextCounts[move.toStatusId] ?? 0) + 1;
    }
  }
  return { columns: next, counts: nextCounts };
}

/**
 * Moves of the same card wait for each other, so the server applies them in order; moves of
 * different cards run side by side (LLD-frontend 6.3, step 7).
 */
export function createMoveQueue() {
  const tails = new Map<string, Promise<unknown>>();
  return {
    run<T>(taskId: string, move: () => Promise<T>): Promise<T> {
      const previous = tails.get(taskId) ?? Promise.resolve();
      const result = previous.then(move, move);
      const tail = result.then(
        () => undefined,
        () => undefined,
      );
      tails.set(taskId, tail);
      void tail.then(() => {
        if (tails.get(taskId) === tail) tails.delete(taskId);
      });
      return result;
    },
  };
}
