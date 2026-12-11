import { Skeleton } from "@/components/ui";

export function EventListSkeleton() {
  return (
    <div aria-busy="true" className="space-y-8">
      <span className="sr-only">Memuat daftar event…</span>

      <div className="space-y-3">
        <Skeleton className="h-11 w-full max-w-md sm:h-10" />
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-11 w-20 sm:h-9" />
          <Skeleton className="h-11 w-20 sm:h-9" />
          <Skeleton className="h-11 w-20 sm:h-9" />
          <Skeleton className="h-11 w-20 sm:h-9" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            className="overflow-hidden rounded-2xl border border-border bg-surface"
            key={index}
          >
            <Skeleton className="aspect-[4/5] w-full" />
            <div className="space-y-2 p-5">
              <Skeleton className="h-3 w-28" />
              <Skeleton className="h-5 w-4/5" />
              <Skeleton className="h-4 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
