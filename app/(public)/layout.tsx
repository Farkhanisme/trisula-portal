import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { getAuthContext } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members } from "@/lib/db/schema";
import { AppShell } from "@/components/nav/AppShell";
import { navUser, workspaceGroups, workspaceLinks } from "@/components/nav/roles";
import type { NavUser, WorkspaceNavGroup } from "@/components/nav/types";

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth = await getAuthContext();
  let workspaces: WorkspaceNavGroup[] = [];
  let user: NavUser | null = null;

  if (auth) {
    const db = getDb();
    const [membership] = await db
      .select()
      .from(organizer_members)
      .where(eq(organizer_members.user_id, auth.user.id))
      .limit(1);

    const hasOrganizer =
      Boolean(membership) || Boolean(auth.supportAccess);
    const organizerOwner =
      !auth.supportAccess && membership?.role === "owner";

    workspaces = workspaceGroups(workspaceLinks(auth, hasOrganizer), {
      organizerOwner,
    });
    user = navUser(auth, undefined, membership?.role);
  }

  return (
    <AppShell area="public" user={user} workspaces={workspaces}>
      {children}
    </AppShell>
  );
}
