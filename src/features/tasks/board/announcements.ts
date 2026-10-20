import { t } from "@/lib/i18n";

import { dropIndex, findColumn, type ColumnIds } from "./dnd";

/**
 * What screen readers hear while a card is moved (LLD-frontend 6.1), e.g. "Picked up WEB-12.
 * Over In progress, position 3 of 7." Reads the board as shown at that moment.
 */

export type BoardSnapshot = {
  columns: ColumnIds;
  keyOf: (taskId: string) => string;
  statusName: (statusId: string) => string;
};

type DragInfo = { active: { id: string | number }; over?: { id: string | number } | null };

/** The card's column and position; over another card of its column, that card's place. */
function where(snapshot: BoardSnapshot, taskId: string, overId?: string) {
  const statusId = findColumn(snapshot.columns, taskId);
  if (!statusId) return null;
  const ids = snapshot.columns[statusId] ?? [];
  return {
    status: snapshot.statusName(statusId),
    position: dropIndex(ids, taskId, overId ?? taskId) + 1,
    total: ids.length,
  };
}

export function boardAnnouncements(snapshot: () => BoardSnapshot) {
  const describe = (event: DragInfo, key: "board.over" | "board.dropped") => {
    const id = String(event.active.id);
    const place = where(snapshot(), id, event.over ? String(event.over.id) : undefined);
    return place ? t(key, { key: snapshot().keyOf(id), ...place }) : undefined;
  };
  return {
    onDragStart: ({ active }: DragInfo) => {
      const id = String(active.id);
      const place = where(snapshot(), id);
      return t("board.pickedUp", {
        key: snapshot().keyOf(id),
        status: place?.status ?? "",
        position: place?.position ?? 0,
        total: place?.total ?? 0,
      });
    },
    // Over its own place nothing has changed, so "Picked up" is not interrupted.
    onDragOver: (event: DragInfo) =>
      event.over && event.over.id !== event.active.id ? describe(event, "board.over") : undefined,
    onDragEnd: (event: DragInfo) => describe(event, "board.dropped"),
    onDragCancel: ({ active }: DragInfo) =>
      t("board.cancelled", { key: snapshot().keyOf(String(active.id)) }),
  };
}
