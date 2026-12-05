import { AppNav, type NavLink } from "@/components/nav/AppNav";
import type { ReactNode } from "react";
import { roleLabel } from "@/components/nav/roles";
import { requirePlatformAdmin, type AuthContext } from "@/lib/auth/guards";

export default async function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth: AuthContext = await requirePlatformAdmin("/platform");

  const links: NavLink[] = [
    { href: "/platform", label: "Ringkasan" },
    { href: "/platform/penyelenggara", label: "Penyelenggara" },
    { href: "/platform/audit", label: "Audit" },
    { href: "/akun", label: "Akun" },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNav
        links={links}
        user={{
          displayName: auth.user.display_name,
          username: auth.user.username,
          roleLabel: roleLabel(auth),
        }}
      />
      <main>{children}</main>
    </div>
  );
}
