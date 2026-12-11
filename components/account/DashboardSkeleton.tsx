import { Skeleton } from "@/components/ui";

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <span className="sr-only">Memuat dashboard…</span>

      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton className="h-24 w-full rounded-2xl" key={index} />
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-4 w-20" />
        </div>
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton className="h-16 w-full rounded-xl" key={index} />
        ))}
      </div>
    </div>
  );
}
