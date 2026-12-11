import type { HTMLAttributes } from "react";

export type GlassPanelProps = HTMLAttributes<HTMLDivElement> & {
  variant?: "panel" | "spotlight";
  padding?: "sm" | "md" | "lg";
};

const PADDING: Record<NonNullable<GlassPanelProps["padding"]>, string> = {
  sm: "p-4",
  md: "p-5",
  lg: "p-6 sm:p-8",
};

export function GlassPanel({
  variant = "panel",
  padding = "md",
  className,
  ...props
}: GlassPanelProps) {
  return (
    <div
      className={[
        variant === "spotlight"
          ? "glass-surface-strong rounded-3xl"
          : "glass-surface rounded-2xl",
        PADDING[padding],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    />
  );
}
