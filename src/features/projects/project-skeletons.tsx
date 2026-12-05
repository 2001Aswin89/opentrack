import { Skeleton } from "@/components/ui/skeleton";
import { BoardSkeleton, ListSkeleton } from "@/features/tasks/task-skeletons";
import type { ProjectView } from "@/lib/nav/routes";

/** Shimmer placeholders for project pages, shaped like what replaces them (DESIGN.md 9). */

export function ProjectHeaderSkeleton() {
  return (
    <div className="flex items-center gap-3">
      <Skeleton className="size-3 rounded-full" />
      <Skeleton className="h-6 w-56 max-w-full" />
      <Skeleton className="h-4 w-10" />
    </div>
  );
}

export function ProjectPageSkeleton({ view }: { view: ProjectView }) {
  return (
    <div className="flex flex-col gap-4">
      <ProjectHeaderSkeleton />
      <div className="flex gap-4 border-b border-border pb-2.5">
        <Skeleton className="h-4 w-10" />
        <Skeleton className="h-4 w-12" />
      </div>
      {view === "board" ? <BoardSkeleton /> : <ListSkeleton />}
    </div>
  );
}

function FieldSkeleton({ wide = true }: { wide?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Skeleton className="h-4 w-24" />
      <Skeleton className={wide ? "h-(--size-control) w-full" : "h-(--size-control) w-32"} />
    </div>
  );
}

export function ProjectSettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-6 w-40" />
      <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 sm:p-6">
        <Skeleton className="h-5 w-20" />
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <FieldSkeleton />
          <FieldSkeleton wide={false} />
        </div>
        <Skeleton className="h-(--size-icon-button) w-64 max-w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    </div>
  );
}

/** A project row on the projects page: colour dot, name, counts and key. */
export function ProjectRowSkeleton() {
  return (
    <div className="flex min-h-(--size-row) items-center gap-3 px-4 py-2">
      <Skeleton className="size-2.5 rounded-full" />
      <Skeleton className="h-4 grow basis-40" />
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-3 w-8" />
    </div>
  );
}
