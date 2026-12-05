import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppNav, type NavLink } from "@/components/nav/AppNav";
import { roleLabel } from "@/components/nav/roles";
import {
  ForbiddenError,
  requireOrganizerMember,
  type OrganizerContext,
} from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

export default async function OrgLayout({
  children,
}: {
  children: ReactNode;
}) {
  let context: OrganizerContext;

  try {
    context = await requireOrganizerMember(undefined, "/org");
  } catch (error) {
    if (error instanceof ForbiddenError) {
      redirect("/akun");
    }
    throw error;
  }

  const db = getDb();
  const [organizer] = await db
    .select({ name: organizers.name, status: organizers.status })
    .from(organizers)
    .where(eq(organizers.id, context.organizerId))
    .limit(1);

  const links: NavLink[] = [
    { href: "/org", label: "Dashboard" },
    { href: "/org/event", label: "Event" },
  ];
  if (!context.isSupport && context.membership?.role === "owner") {
    links.push({ href: "/org/profil", label: "Profil" });
    links.push({ href: "/org/staf", label: "Staf" });
  }
  if (context.user.is_platform_admin === 1) {
    links.push({ href: "/platform", label: "Platform" });
  }
  links.push({ href: "/akun", label: "Akun" });

  const role = context.isSupport
    ? "Dukungan (baca)"
    : roleLabel(context, context.membership?.role);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNav
        links={links}
        user={{
          displayName: organizer?.name ?? context.user.display_name,
          username: context.user.username,
          roleLabel: role,
        }}
      />
      <main>{children}</main>
    </div>
  );
}
