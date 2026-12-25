import Link from "next/link";
import type { WorkspaceArea, WorkspaceAreaKey } from "./types";

export function WorkspaceHeading({
  workspaces,
  current,
}: {
  workspaces: WorkspaceArea[];
  current: WorkspaceAreaKey;
}) {
  const currentArea = workspaces.find((item) => item.key === current);

  if (!currentArea) {
    return null;
  }

  return (
    <p className="px-3 font-display text-sm font-semibold uppercase tracking-[0.14em] text-foreground">
      {currentArea.label}
    </p>
  );
}

type WorkspaceLinksProps = {
  workspaces: WorkspaceArea[];
  heading: string;
  exclude?: WorkspaceAreaKey;
  onNavigate?: () => void;
  className?: string;
};

export function WorkspaceLinks({
  workspaces,
  heading,
  exclude,
  onNavigate,
  className,
}: WorkspaceLinksProps) {
  const items = exclude
    ? workspaces.filter((item) => item.key !== exclude)
    : workspaces;

  if (items.length === 0) {
    return null;
  }

  return (
    <div
      className={[
        "border-t border-border pt-3",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        {heading}
      </p>
      <nav aria-label={heading} className="mt-1 flex flex-col gap-0.5">
        {items.map((item) => (
          <Link
            className="flex min-h-11 items-center rounded-[10px] px-3 text-sm font-medium text-muted transition hover:bg-surface-2 hover:text-foreground lg:min-h-9"
            href={item.href}
            key={item.key}
            onClick={onNavigate}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
