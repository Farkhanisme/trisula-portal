import type { SelectHTMLAttributes } from "react";

export const selectClasses =
  "min-h-11 w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:text-sm aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/40";

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={[selectClasses, className].filter(Boolean).join(" ")} {...props} />;
}
