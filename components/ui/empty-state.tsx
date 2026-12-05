import type { ReactNode } from "react";

export type EmptyStateProps = {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ children, action, className }: EmptyStateProps) {
  return (
    <div
      className={[
        "rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-sm text-muted",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}
