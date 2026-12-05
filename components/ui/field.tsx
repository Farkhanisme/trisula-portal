import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

export type FieldProps = {
  label: ReactNode;
  htmlFor?: string;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
};

type ControlProps = {
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function Field({ label, htmlFor, error, children, className }: FieldProps) {
  const errorId = htmlFor && error ? `${htmlFor}-error` : undefined;

  let control = children;
  if (errorId && isValidElement<ControlProps>(children)) {
    const existing = children.props["aria-describedby"];
    control = cloneElement(children as ReactElement<ControlProps>, {
      "aria-describedby": [existing, errorId].filter(Boolean).join(" "),
      "aria-invalid": true,
    });
  }

  return (
    <div className={["space-y-1", className].filter(Boolean).join(" ")}>
      <label className="block text-sm font-medium text-foreground" htmlFor={htmlFor}>
        {label}
      </label>
      {control}
      {error ? (
        <p className="text-xs text-danger-foreground" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
