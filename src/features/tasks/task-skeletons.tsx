import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shimmer placeholders shaped like the board and the list (DESIGN.md 9), so the page does not
 * jump when tasks arrive. Decorative only: the surrounding LoadingRegion announces loading.
 */

const COLUMNS = 3;
const CARDS_PER_COLUMN = [3, 2, 1];
const GROUPS = 2;
const ROWS_PER_GROUP = [3, 2];

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-card border border-border bg-surface-raised p-3">
      <Skeleton className="h-4 w-4/5" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-4 w-14" />
        <Skeleton className="h-3 w-10" />
      </div>
    </div>
  );
}

export function BoardSkeleton() {
  return (
    <div className="-mx-4 flex items-start gap-3 overflow-hidden px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      {Array.from({ length: COLUMNS }, (_, column) => (
        <div
          key={column}
          className="flex w-(--width-column) shrink-0 flex-col gap-2 rounded-card bg-surface-muted p-2"
        >
          <div className="flex items-center gap-2 px-1 py-1.5">
            <Skeleton className="size-4 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
          {Array.from({ length: CARDS_PER_COLUMN[column] ?? 1 }, (_, card) => (
            <CardSkeleton key={card} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      {Array.from({ length: GROUPS }, (_, group) => (
        <div key={group} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <Skeleton className="size-4 rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="divide-y divide-border rounded-card border border-border bg-surface">
            {Array.from({ length: ROWS_PER_GROUP[group] ?? 1 }, (_, row) => (
              <div
                key={row}
                className="flex min-h-(--size-row) flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2"
              >
                <Skeleton className="h-4 grow basis-60" />
                <Skeleton className="h-3 w-12" />
                <Skeleton className="h-4 w-14" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The task drawer while its task loads: title, property rows and description. */
export function DrawerSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-7 w-4/5" />
      <div className="grid grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-3">
        {[0, 1, 2, 3, 4].map((row) => (
          <div key={row} className="contents">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-6 w-32" />
          </div>
        ))}
      </div>
      <Skeleton className="h-24 w-full" />
    </div>
  );
}
