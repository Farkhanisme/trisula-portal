"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { logoutAction } from "@/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { buttonClasses } from "@/components/ui";
import type { NavLink, NavUser } from "./AppNav";

type MobileNavProps = {
  links: NavLink[];
  user: NavUser | null;
};

export function MobileNav({ links, user }: MobileNavProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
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

  function close() {
    setOpen(false);
  }

  return (
    <div className="md:hidden" ref={containerRef}>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-label={open ? "Tutup menu navigasi" : "Buka menu navigasi"}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border text-muted transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        data-testid="mobile-nav-toggle"
        onClick={() => setOpen((value) => !value)}
        ref={toggleRef}
        type="button"
      >
        {open ? (
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        )}
      </button>

      {open ? (
        <div
          className="absolute inset-x-0 top-full z-40 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-border bg-background/95 px-4 py-4 shadow-lg backdrop-blur-xl"
          data-testid="mobile-nav-panel"
          id={panelId}
        >
        <nav className="flex flex-col gap-1 text-sm">
          {links.map((link) => (
            <Link
              className="rounded-xl px-3 py-3 text-muted transition hover:bg-surface-2 hover:text-foreground"
              href={link.href}
              key={link.href}
              onClick={close}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-sm">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="font-medium text-foreground">
                  {user.displayName}
                </p>
                <p className="text-xs uppercase tracking-wide text-primary-text">
                  {user.roleLabel}
                </p>
              </div>
              <form action={logoutAction}>
                <button
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                  })}
                  onClick={close}
                  type="submit"
                >
                  Keluar
                </button>
              </form>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                className="rounded-full px-3 py-2 text-muted transition hover:text-foreground"
                href="/masuk"
                onClick={close}
              >
                Masuk
              </Link>
              <Link
                className={buttonClasses({ size: "sm" })}
                href="/daftar"
                onClick={close}
              >
                Daftar
              </Link>
            </div>
          )}
        </div>
        </div>
      ) : null}
    </div>
  );
}
