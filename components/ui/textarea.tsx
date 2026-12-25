import type { TextareaHTMLAttributes } from "react";

export const textareaClasses =
  "min-h-[96px] w-full resize-y rounded-[10px] border border-border bg-surface px-3 py-2 text-base text-foreground placeholder:text-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/40";

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={[textareaClasses, className].filter(Boolean).join(" ")} {...props} />;
}
