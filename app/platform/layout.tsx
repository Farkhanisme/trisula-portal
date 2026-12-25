import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { AppShell } from "@/components/nav/AppShell";
import {
  navUser,
  workspaceGroups,
  workspaceLinks,
} from "@/components/nav/roles";
import { requirePlatformAdmin, type AuthContext } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members } from "@/lib/db/schema";

export default async function PlatformLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth: AuthContext = await requirePlatformAdmin("/platform");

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
  const workspaces = workspaceGroups(workspaceLinks(auth, hasOrganizer), {
    organizerOwner,
  });
  const user = navUser(auth);

  return (
    <AppShell area="platform" workspaces={workspaces} user={user}>
      {children}
    </AppShell>
  );
}
