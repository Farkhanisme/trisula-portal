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

export function PageContainer({
  size = "default",
  className,
  children,
}: PageContainerProps) {
  return (
    <main
      className={[
        "mx-auto w-full space-y-6 px-4 py-8 sm:px-6 sm:py-12",
        SIZES[size],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </main>
  );
}
