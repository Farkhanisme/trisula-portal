import type { ReactNode } from "react";

export type ContainerSize = "narrow" | "default" | "wide" | "xwide";

const SIZES: Record<ContainerSize, string> = {
  narrow: "max-w-2xl",
  default: "max-w-3xl",
  wide: "max-w-4xl",
  xwide: "max-w-5xl",
};

export type PageContainerProps = {
  size?: ContainerSize;
  className?: string;
  children: ReactNode;
};

function hasToken(className: string | undefined, prefixes: string[]): boolean {
  if (!className) {
    return false;
  }

  return className
    .split(/\s+/)
    .some((token) => prefixes.some((prefix) => token.startsWith(prefix)));
}

export function PageContainer({
  size = "default",
  className,
  children,
}: PageContainerProps) {
  // Callers that supply their own width/spacing/padding win deterministically
  // instead of relying on Tailwind's generated class order.
  const hasWidth = hasToken(className, ["max-w-"]);
  const hasSpacing = hasToken(className, ["space-y-"]);
  const hasPadding = hasToken(className, ["py-", "p-"]);

  return (
    <div
      className={[
        "mx-auto w-full px-4 sm:px-6",
        hasPadding ? "" : "py-8 sm:py-12",
        hasSpacing ? "" : "space-y-6",
        hasWidth ? "" : SIZES[size],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="page-container"
    >
      {children}
    </div>
  );
}
