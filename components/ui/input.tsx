import type { InputHTMLAttributes } from "react";

export const inputClasses =
  "w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={[inputClasses, className].filter(Boolean).join(" ")} {...props} />;
}
