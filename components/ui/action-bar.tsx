import type { ReactNode } from "react";

export type ActionBarProps = {
  children: ReactNode;
  className?: string;
};

export function ActionBar({ children, className }: ActionBarProps) {
  return (
    <div
      data-testid="action-bar"
      className={[
        "sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur",
        "pb-[calc(0.75rem+env(safe-area-inset-bottom))]",
        "md:static md:border-0 md:bg-transparent md:p-0 md:pb-0 md:shadow-none md:backdrop-blur-none",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </div>
  );
}
