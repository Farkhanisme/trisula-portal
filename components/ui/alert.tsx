import type { HTMLAttributes } from "react";

export type AlertTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONES: Record<AlertTone, string> = {
  neutral: "border-border bg-surface-2 text-foreground",
  success: "border-success/30 bg-success-soft text-success-foreground",
  warning: "border-warning/30 bg-warning-soft text-warning-foreground",
  danger: "border-danger/30 bg-danger-soft text-danger-foreground",
  info: "border-info/30 bg-info-soft text-info-foreground",
};

export type AlertProps = HTMLAttributes<HTMLDivElement> & {
  tone?: AlertTone;
};

export function Alert({ tone = "info", className, ...props }: AlertProps) {
  return (
    <div
      className={["rounded-xl border px-3 py-2 text-sm", TONES[tone], className]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
