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
  neutral: "bg-muted",
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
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
        "rounded-2xl border border-border bg-surface p-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={["h-1.5 w-1.5 rounded-full", TONES[tone]]
            .filter(Boolean)
            .join(" ")}
        />
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          {label}
        </p>
      </div>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
