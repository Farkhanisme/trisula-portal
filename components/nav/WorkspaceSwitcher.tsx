"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { WorkspaceArea, WorkspaceAreaKey } from "./types";

type WorkspaceSwitcherProps = {
  workspaces: WorkspaceArea[];
  current: WorkspaceAreaKey;
};

export function WorkspaceSwitcher({
  workspaces,
  current,
}: WorkspaceSwitcherProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const currentArea = workspaces.find((item) => item.key === current);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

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
    <div className="relative" ref={containerRef}>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Ganti ruang kerja, saat ini ${currentArea.label}`}
        className="inline-flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 text-xs font-semibold text-foreground transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={() => setOpen((value) => !value)}
        ref={buttonRef}
        type="button"
      >
        <span>{currentArea.label}</span>
        <svg
          aria-hidden="true"
          className={[
            "h-3.5 w-3.5 text-muted transition",
            open ? "rotate-180" : "",
          ].join(" ")}
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open ? (
        <div
          className="absolute left-0 top-full z-50 mt-2 w-full min-w-48 rounded-xl border border-border bg-surface p-1 shadow-lg"
          id={panelId}
        >
          <nav
            aria-label="Pilih ruang kerja"
            className="flex flex-col gap-0.5"
          >
            {workspaces.map((item) => {
              const active = item.key === current;
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={[
                    "flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition lg:min-h-9",
                    active
                      ? "bg-primary-soft text-primary-text"
                      : "text-muted hover:bg-surface-2 hover:text-foreground",
                  ].join(" ")}
                  href={item.href}
                  key={item.key}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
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
      ) : null}
    </div>
  );
}
