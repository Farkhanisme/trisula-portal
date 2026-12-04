import Link from "next/link";
import { logoutAction } from "@/actions/auth";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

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
    <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-6 py-4">
        <Link className="flex items-center gap-2" href="/">
          <span className="inline-block h-3 w-3 rotate-45 bg-amber-400" />
          <span className="text-sm font-semibold uppercase tracking-[0.25em] text-slate-100">
            Trisula
          </span>
        </Link>

        <nav className="flex flex-wrap items-center gap-1 text-sm">
          {links.map((link) => (
            <Link
              className="rounded-full px-3 py-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-white"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3 text-sm">
          <ThemeToggle />
          {user ? (
            <>
              <div className="text-right">
                <p className="font-medium text-slate-100">{user.displayName}</p>
                <p className="text-xs uppercase tracking-wide text-amber-300">
                  {user.roleLabel}
                </p>
              </div>
              <form action={logoutAction}>
                <button
                  className="rounded-full border border-slate-700 px-3 py-1.5 text-slate-300 transition hover:border-slate-500 hover:text-white"
                  type="submit"
                >
                  Keluar
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                className="rounded-full px-3 py-1.5 text-slate-300 transition hover:text-white"
                href="/masuk"
              >
                Masuk
              </Link>
              <Link
                className="rounded-full bg-amber-400 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-amber-300"
                href="/daftar"
              >
                Daftar
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
