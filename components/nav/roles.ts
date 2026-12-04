import type { AuthContext } from "@/lib/auth/guards";
import type { NavLink } from "./AppNav";

export function roleLabel(
  auth: AuthContext,
  organizerRole?: string | null,
): string {
  if (auth.supportAccess) {
    return "Dukungan (baca)";
  }
  if (auth.user.is_platform_admin === 1) {
    return "Platform Admin";
  }
  if (organizerRole === "owner") {
    return "Owner";
  }
  if (organizerRole) {
    return "Admin Organizer";
  }
  return "Pendaftar";
}

export function accountLinks(
  auth: AuthContext,
  hasOrganizer: boolean,
): NavLink[] {
  const links: NavLink[] = [{ href: "/akun", label: "Akun" }];
  links.push({ href: "/akun/atlet", label: "Atlet" });

  if (auth.user.is_platform_admin === 1 || auth.supportAccess) {
    links.push({ href: "/platform", label: "Platform" });
  }
  if (hasOrganizer) {
    links.push({ href: "/org", label: "Organizer" });
  }

  return links;
}
