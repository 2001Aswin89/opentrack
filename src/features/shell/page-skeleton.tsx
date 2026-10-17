import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";

/** Neutral page shimmer, for the moment before the demo knows which page was asked for. */
export function PageSkeleton() {
  return (
    <LoadingRegion
      label={t("shell.loadingPage")}
      className="flex w-full flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8"
    >
      <Skeleton className="h-6 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
      <Skeleton className="h-40 w-full rounded-card" />
    </LoadingRegion>
  );
}
