import type { HTMLAttributes } from "react";

export type SkeletonProps = HTMLAttributes<HTMLDivElement>;

export function Skeleton({ className, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={["animate-pulse rounded-xl bg-surface-2", className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
