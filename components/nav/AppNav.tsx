import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { buttonClasses } from "@/components/ui";
import { MobileNav } from "./MobileNav";

export type NavLink = {
  href: string;
  label: string;
};

export type NavUser = {
  displayName: string;
  username: string;
  roleLabel: string;
};

type AppNavProps = {
  links: NavLink[];
  user: NavUser | null;
};

export function AppNav({ links, user }: AppNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-border/70 bg-background/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6 sm:py-4">
        <Link className="flex items-center gap-2" href="/">
          <span className="inline-block h-3 w-3 rotate-45 bg-primary shadow-sm" />
          <span className="text-sm font-semibold uppercase tracking-[0.25em] text-foreground">
            Trisula
          </span>
        </Link>

        <nav className="hidden flex-wrap items-center gap-1 text-sm md:flex">
          {links.map((link) => (
            <Link
              className="rounded-full px-3 py-1.5 text-muted transition hover:bg-surface-2 hover:text-foreground"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-3 text-sm md:flex">
          <ThemeToggle />
          {user ? (
            <>
              <div className="text-right">
                <p className="font-medium text-foreground">{user.displayName}</p>
                <p className="text-xs uppercase tracking-wide text-primary-text">
                  {user.roleLabel}
                </p>
              </div>
              <form action={logoutAction}>
                <button
                  className={buttonClasses({ variant: "secondary", size: "sm" })}
                  type="submit"
                >
                  Keluar
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                className="rounded-full px-3 py-1.5 text-muted transition hover:text-foreground"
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
            </>
          )}
        </div>

        <div className="ml-auto md:hidden">
          <MobileNav links={links} user={user} />
        </div>
      </div>
    </header>
  );
}
