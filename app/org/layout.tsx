import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/nav/AppShell";
import { navUser, orgSections, roleLabel, workspaceLinks } from "@/components/nav/roles";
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

  const isOwner =
    !context.isSupport && context.membership?.role === "owner";
  const role = context.isSupport
    ? "Dukungan (baca)"
    : roleLabel(context, context.membership?.role);
  const user = navUser(
    context,
    organizer?.name ?? context.user.display_name,
    context.membership?.role,
  );
  const workspaces = workspaceLinks(context, true);
  const approved = organizer?.status === "approved";
  const pending = organizer?.status === "pending";

  return (
    <AppShell
      area="org"
      workspaces={workspaces}
      eventNav
      sections={orgSections(isOwner)}
      user={{ ...user, roleLabel: role }}
      workspace={{
        label: "Organizer",
        name: organizer?.name ?? context.user.display_name,
        badge: approved ? "Approved" : pending ? "Menunggu" : "Ditangguhkan",
        badgeTone: approved ? "success" : pending ? "warning" : "danger",
      }}
    >
      {children}
    </AppShell>
  );
}
