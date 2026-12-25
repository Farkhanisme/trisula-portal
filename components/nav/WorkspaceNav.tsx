import Link from "next/link";
import type { WorkspaceArea, WorkspaceAreaKey } from "./types";

type WorkspaceNavProps = {
  workspaces: WorkspaceArea[];
  current: WorkspaceAreaKey;
};

export function WorkspaceNav({ workspaces, current }: WorkspaceNavProps) {
  const currentArea = workspaces.find((item) => item.key === current);

  if (!currentArea) {
    return null;
  }

  if (workspaces.length <= 1) {
    return (
      <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        {currentArea.label}
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
        Ruang kerja
      </p>
      <nav aria-label="Ruang kerja" className="flex flex-col gap-0.5">
        {workspaces.map((item) => {
          const active = item.key === current;
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={[
                "flex min-h-11 items-center justify-between gap-2 rounded-[10px] px-3 text-sm font-medium transition lg:min-h-9",
                active
                  ? "bg-primary-soft text-primary-text"
                  : "text-muted hover:bg-surface-2 hover:text-foreground",
              ].join(" ")}
              href={item.href}
              key={item.key}
            >
              <span>{item.label}</span>
              {active ? (
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="m5 12 4 4L19 6" />
                </svg>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
