import type { AuthContext } from "@/lib/auth/guards";
import type {
  NavSection,
  NavUser,
  WorkspaceArea,
  WorkspaceNavGroup,
} from "./types";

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

export function workspaceLinks(
  auth: AuthContext | null,
  hasOrganizer: boolean,
): WorkspaceArea[] {
  if (!auth) {
    return [];
  }

  const links: WorkspaceArea[] = [
    { href: "/akun", key: "akun", label: "Akun" },
  ];

  if (hasOrganizer || Boolean(auth.supportAccess)) {
    links.push({ href: "/org", key: "org", label: "Organizer" });
  }

  if (auth.user.is_platform_admin === 1 || auth.supportAccess) {
    links.push({ href: "/platform", key: "platform", label: "Platform" });
  }

  return links;
}

export function navUser(
  auth: AuthContext,
  displayName?: string,
  organizerRole?: string | null,
): NavUser {
  return {
    displayName: displayName ?? auth.user.display_name,
    username: auth.user.username,
    roleLabel: roleLabel(auth, organizerRole),
  };
}

export const akunSections: NavSection[] = [
  { href: "/akun", label: "Ringkasan", icon: "dashboard" },
  { href: "/akun/atlet", label: "Atlet", icon: "profile" },
  { href: "/akun/pendaftaran", label: "Pendaftaran", icon: "registrations" },
  { href: "/akun/password", label: "Ganti password", icon: "password" },
];

export function orgSections(isOwner: boolean): NavSection[] {
  const sections: NavSection[] = [
    { href: "/org", label: "Dashboard", icon: "dashboard" },
    { href: "/org/event", label: "Event", icon: "event" },
  ];

  if (isOwner) {
    sections.push({ href: "/org/staf", label: "Staf", icon: "staff" });
    sections.push({ href: "/org/profil", label: "Profil", icon: "profile" });
  }

  return sections;
}

export const platformSections: NavSection[] = [
  { href: "/platform", label: "Ringkasan", icon: "dashboard" },
  {
    href: "/platform/penyelenggara",
    label: "Penyelenggara",
    icon: "organizers",
  },
  { href: "/platform/audit", label: "Audit", icon: "audit" },
];

export function workspaceGroups(
  workspaces: WorkspaceArea[],
  options: { organizerOwner?: boolean } = {},
): WorkspaceNavGroup[] {
  return workspaces.map((workspace) => {
    if (workspace.key === "akun") {
      return { ...workspace, sections: akunSections };
    }
    if (workspace.key === "org") {
      return {
        ...workspace,
        sections: orgSections(Boolean(options.organizerOwner)),
      };
    }
    return { ...workspace, sections: platformSections };
  });
}
