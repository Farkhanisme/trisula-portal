export type StepperProps = {
  steps: string[];
  current: number;
  className?: string;
};

export function Stepper({ steps, current, className }: StepperProps) {
  return (
    <ol
      className={["flex flex-wrap items-center gap-2", className].filter(Boolean).join(" ")}
      aria-label="Langkah"
    >
      {steps.map((step, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        const marker =
          state === "upcoming"
            ? "border border-border text-muted"
            : state === "done"
              ? "border border-primary/40 bg-primary-soft text-primary-text"
              : "border border-primary bg-primary-button text-primary-foreground";

        return (
          <li className="flex items-center gap-2" key={`${index}-${step}`}>
            <span
              aria-current={state === "current" ? "step" : undefined}
              className={[
                "inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold",
                marker,
              ].join(" ")}
            >
              {index + 1}
            </span>
            <span
              className={[
                "text-sm",
                state === "current" ? "font-semibold text-foreground" : "text-muted",
              ].join(" ")}
            >
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
