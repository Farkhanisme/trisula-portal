"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { NavArea, NavAreaKey } from "./types";

type AreaDropdownProps = {
  areas: NavArea[];
  current: NavAreaKey;
  className?: string;
  inline?: boolean;
  onNavigate?: () => void;
};

export function AreaDropdown({
  areas,
  current,
  className,
  inline = false,
  onNavigate,
}: AreaDropdownProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const currentArea = areas.find((item) => item.key === current);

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

  if (!currentArea || areas.length <= 1) {
    return null;
  }

  return (
    <div
      className={["relative", className].filter(Boolean).join(" ")}
      ref={containerRef}
    >
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Ganti area"
        className="inline-flex h-11 w-full items-center justify-between gap-2 rounded-full border border-border bg-surface px-3 text-xs font-semibold text-foreground transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 lg:h-9 lg:w-auto"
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
          className={[
            "rounded-xl border border-border bg-surface p-1 shadow-lg",
            inline
              ? "mt-2"
              : "absolute left-0 top-full z-50 mt-2 min-w-48",
          ].join(" ")}
          id={panelId}
        >
          <nav aria-label="Pilih area" className="flex flex-col gap-0.5">
            {areas.map((item) => {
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
                  onClick={() => {
                    setOpen(false);
                    onNavigate?.();
                  }}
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
