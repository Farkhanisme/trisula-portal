"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { logoutAction } from "@/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";
import type {
  NavAreaKey,
  NavIcon,
  NavLink,
  NavSection,
  NavUser,
  Workspace,
  WorkspaceArea,
} from "./types";

export type AppShellProps = {
  area: NavAreaKey;
  workspaces: WorkspaceArea[];
  sections?: NavSection[];
  workspace?: Workspace;
  user: NavUser | null;
  eventNav?: boolean;
  children: ReactNode;
};

const ROOT_HREFS = new Set(["/", "/akun", "/org", "/platform"]);

const PUBLIC_LINKS: NavLink[] = [
  { href: "/", label: "Beranda" },
  { href: "/event", label: "Event" },
];

function isSectionActive(pathname: string, href: string): boolean {
  if (ROOT_HREFS.has(href)) {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function eventIdFromPath(pathname: string): string | null {
  const [, root, event, id] = pathname.split("/");
  if (root !== "org" || event !== "event" || !id || id === "baru") {
    return null;
  }
  return id;
}

type EventLink = NavLink & { prefix?: boolean };

function eventLinks(id: string): EventLink[] {
  const base = `/org/event/${id}`;
  return [
    { href: base, label: "Ringkasan" },
    { href: `${base}/kategori`, label: "Kategori" },
    { href: `${base}/verifikasi`, label: "Verifikasi", prefix: true },
    { href: `${base}/ekspor`, label: "Ekspor" },
    { href: `${base}/audit`, label: "Audit" },
  ];
}

function isEventLinkActive(pathname: string, link: EventLink): boolean {
  return link.prefix
    ? pathname === link.href || pathname.startsWith(`${link.href}/`)
    : pathname === link.href;
}

function SectionIcon({ icon }: { icon?: NavIcon }) {
  const common = {
    "aria-hidden": true as const,
    className: "h-4 w-4",
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 1.8,
    viewBox: "0 0 24 24",
  };

  switch (icon) {
    case "dashboard":
      return (
        <svg {...common}>
          <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
        </svg>
      );
    case "event":
      return (
        <svg {...common}>
          <path d="M4 6h16v14H4zM8 3v4M16 3v4M4 10h16" />
        </svg>
      );
    case "staff":
      return (
        <svg {...common}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case "registrations":
      return (
        <svg {...common}>
          <path d="M9 3h6l1 3h3v15H5V6h3zM9 12h6M9 16h4" />
        </svg>
      );
    case "password":
      return (
        <svg {...common}>
          <path d="M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5zM12 15v2" />
        </svg>
      );
    case "organizers":
      return (
        <svg {...common}>
          <path d="M4 21V5h10v16M14 9h6v12M8 9h2M8 13h2M8 17h2M17 13h1M17 17h1M2 21h20" />
        </svg>
      );
    case "audit":
      return (
        <svg {...common}>
          <path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h4" />
        </svg>
      );
    case "home":
      return (
        <svg {...common}>
          <path d="m4 11 8-7 8 7v10H4zM9 21v-6h6v6" />
        </svg>
      );
    default:
      return null;
  }
}

function SectionNav({
  sections,
  pathname,
  eventId,
  onNavigate,
  className,
}: {
  sections: NavSection[];
  pathname: string;
  eventId: string | null;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <nav
      aria-label="Navigasi area"
      className={["flex flex-col gap-0.5", className]
        .filter(Boolean)
        .join(" ")}
    >
      {sections.map((section) => {
        const active = isSectionActive(pathname, section.href);
        return (
          <div key={section.href}>
            <Link
              aria-current={active ? "page" : undefined}
              className={[
                "flex items-center gap-3 rounded-[10px] px-3 py-2 text-sm font-medium transition",
                active
                  ? "bg-primary-soft text-primary-text"
                  : "text-muted hover:bg-surface-2 hover:text-foreground",
              ].join(" ")}
              href={section.href}
              onClick={onNavigate}
            >
              <SectionIcon icon={section.icon} />
              <span>{section.label}</span>
            </Link>

            {section.label === "Event" && eventId ? (
              <div className="ml-[18px] mt-1 flex flex-col gap-0.5 border-l border-border pl-3">
                {eventLinks(eventId).map((link) => {
                  const subActive = isEventLinkActive(pathname, link);
                  return (
                    <Link
                      aria-current={subActive ? "page" : undefined}
                      className={[
                        "rounded-lg px-3 py-1.5 text-xs font-medium transition",
                        subActive
                          ? "bg-surface-2 text-primary-text"
                          : "text-muted hover:bg-surface-2 hover:text-foreground",
                      ].join(" ")}
                      href={link.href}
                      key={link.href}
                      onClick={onNavigate}
                    >
                      {link.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

function WorkspaceBlock({ workspace }: { workspace: Workspace }) {
  return (
    <div className="px-2">
      <p className="font-display text-sm font-semibold text-foreground">
        {workspace.name}
      </p>
      {workspace.badge ? (
        <Badge className="mt-2" tone={workspace.badgeTone ?? "neutral"}>
          {workspace.badge}
        </Badge>
      ) : null}
    </div>
  );
}

export function AppShell({
  area,
  workspaces,
  sections = [],
  workspace,
  user,
  eventNav = false,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const eventId = eventNav ? eventIdFromPath(pathname) : null;

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  useEffect(() => {
    if (!open) {
      return;
    }

    panelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-border/70 bg-background/95 px-4 sm:px-6">
        <Link className="flex flex-none items-center gap-2" href="/">
          <span className="inline-block h-3 w-3 rotate-45 bg-primary shadow-sm" />
          <span className="text-sm font-semibold uppercase tracking-[0.24em] text-foreground">
            Trisula
          </span>
        </Link>

        <nav
          aria-label="Navigasi publik"
          className="hidden items-center lg:flex"
        >
          {PUBLIC_LINKS.map((link) => {
            const active = isSectionActive(pathname, link.href);
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={[
                  "flex h-16 items-center border-b-2 px-3 text-sm font-medium transition",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted hover:text-foreground",
                ].join(" ")}
                href={link.href}
                key={link.href}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <>
              <div className="hidden text-right lg:block">
                <p className="text-sm font-medium text-foreground">
                  {user.displayName}
                </p>
                <p className="text-xs uppercase tracking-wide text-primary-text">
                  {user.roleLabel}
                </p>
              </div>
              <ThemeToggle />
              {area === "public" ? (
                <div className="hidden lg:block">
                  <Link
                    className={buttonClasses({ size: "sm" })}
                    href="/akun"
                  >
                    Dashboard
                  </Link>
                </div>
              ) : null}
              <form action={logoutAction} className="hidden lg:block">
                <button
                  className={buttonClasses({
                    variant: "secondary",
                    size: "sm",
                  })}
                  type="submit"
                >
                  Keluar
                </button>
              </form>
            </>
          ) : (
            <>
              <ThemeToggle />
              <div className="hidden items-center gap-2 lg:flex">
                <Link
                  className="rounded-full px-3 py-1.5 text-sm text-muted transition hover:text-foreground"
                  href="/masuk"
                >
                  Masuk
                </Link>
                <Link
                  className={buttonClasses({ size: "sm" })}
                  href="/daftar"
                >
                  Daftar
                </Link>
              </div>
            </>
          )}

          <button
            aria-controls={open ? panelId : undefined}
            aria-expanded={open}
            aria-label={open ? "Tutup menu navigasi" : "Buka menu navigasi"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border text-muted transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 lg:hidden"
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
        </div>
      </header>

      {area === "public" ? (
        <main>{children}</main>
      ) : (
        <div className="lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
          <aside
            className="hidden border-r border-border bg-surface px-3 py-5 lg:sticky lg:top-16 lg:flex lg:h-[calc(100dvh-4rem)] lg:flex-col lg:gap-4"
            data-testid="workspace-sidebar"
          >
            <div className="space-y-2">
              <WorkspaceSwitcher current={area} workspaces={workspaces} />
              {workspace ? <WorkspaceBlock workspace={workspace} /> : null}
            </div>

            <SectionNav
              eventId={eventId}
              pathname={pathname}
              sections={sections}
            />
          </aside>

          <main className="relative min-w-0">
            <div
              aria-hidden="true"
              className="workspace-mesh pointer-events-none absolute inset-x-0 top-0 h-64"
              data-testid="workspace-mesh"
            />
            <div className="relative">{children}</div>
          </main>
        </div>
      )}

      {open ? (
        <>
          <div
            aria-hidden="true"
            className="app-scrim fixed inset-x-0 bottom-0 top-16 z-40 lg:hidden"
            onClick={close}
          />
          <div
            aria-label="Menu navigasi"
            className="fixed bottom-0 right-0 top-16 z-50 w-80 max-w-[85vw] overflow-y-auto border-l border-border bg-surface px-4 py-4 shadow-xl outline-none lg:hidden"
            data-testid="mobile-nav-panel"
            id={panelId}
            ref={panelRef}
            role="dialog"
            tabIndex={-1}
          >
            <p className="font-display text-sm font-semibold text-foreground">
              Menu
            </p>

            <div className="mt-4">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                Jelajahi
              </p>
              <nav
                aria-label="Navigasi publik"
                className="mt-1 flex flex-col gap-1"
              >
                {PUBLIC_LINKS.map((link) => {
                  const active = isSectionActive(pathname, link.href);
                  return (
                    <Link
                      aria-current={active ? "page" : undefined}
                      className={[
                        "rounded-[10px] px-3 py-2 text-sm font-medium transition",
                        active
                          ? "bg-primary-soft text-primary-text"
                          : "text-muted hover:bg-surface-2 hover:text-foreground",
                      ].join(" ")}
                      href={link.href}
                      key={link.href}
                      onClick={close}
                    >
                      {link.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {user && workspaces.length > 0 ? (
              <div className="mt-5">
                <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Ruang kerja
                </p>
                <nav
                  aria-label="Ruang kerja"
                  className="mt-1 flex flex-col gap-1"
                >
                  {workspaces.map((item) => {
                    const active = item.key === area;
                    return (
                      <Link
                        aria-current={active ? "page" : undefined}
                        className={[
                          "rounded-[10px] px-3 py-2 text-sm font-medium transition",
                          active
                            ? "bg-primary-soft text-primary-text"
                            : "text-muted hover:bg-surface-2 hover:text-foreground",
                        ].join(" ")}
                        href={item.href}
                        key={item.key}
                        onClick={close}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
                {area !== "public" && workspace ? (
                  <div className="mt-3 border-t border-border pt-3">
                    <WorkspaceBlock workspace={workspace} />
                  </div>
                ) : null}
              </div>
            ) : null}

            {area !== "public" ? (
              <SectionNav
                className="mt-5"
                eventId={eventId}
                onNavigate={close}
                pathname={pathname}
                sections={sections}
              />
            ) : null}

            <div className="mt-6 border-t border-border pt-4">
              {user ? (
                <>
                  <p className="text-sm font-medium text-foreground">
                    {user.displayName}
                  </p>
                  <p className="text-xs uppercase tracking-wide text-primary-text">
                    {user.roleLabel}
                  </p>
                  <form action={logoutAction} className="mt-3">
                    <button
                      className={buttonClasses({
                        variant: "secondary",
                        className: "w-full",
                      })}
                      type="submit"
                    >
                      Keluar
                    </button>
                  </form>
                </>
              ) : (
                <div className="flex flex-col gap-2">
                  <Link
                    className={buttonClasses({
                      variant: "secondary",
                      className: "w-full",
                    })}
                    href="/masuk"
                    onClick={close}
                  >
                    Masuk
                  </Link>
                  <Link
                    className={buttonClasses({ className: "w-full" })}
                    href="/daftar"
                    onClick={close}
                  >
                    Daftar
                  </Link>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
