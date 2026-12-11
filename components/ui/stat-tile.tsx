import type { HTMLAttributes, ReactNode } from "react";

export type StatTileTone =
  | "neutral"
  | "primary"
  | "success"
  | "warning"
  | "danger";

export type StatTileProps = HTMLAttributes<HTMLDivElement> & {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: StatTileTone;
};

const TONES: Record<StatTileTone, string> = {
  neutral: "border-l-border",
  primary: "border-l-primary",
  success: "border-l-success",
  warning: "border-l-warning",
  danger: "border-l-danger",
};

export function StatTile({
  label,
  value,
  hint,
  tone = "neutral",
  className,
  ...props
}: StatTileProps) {
  return (
    <div
      className={[
        "rounded-2xl border border-l-2 border-border bg-surface p-4",
        TONES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
