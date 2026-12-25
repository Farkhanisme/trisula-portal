import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members } from "@/lib/db/schema";
import { AppShell } from "@/components/nav/AppShell";
import { akunSections, navUser, workspaceLinks } from "@/components/nav/roles";

export default async function AkunLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth = await getAuthContext();
  if (!auth) {
    redirect("/masuk");
  }

  const db = getDb();
  const [membership] = await db
    .select()
    .from(organizer_members)
    .where(eq(organizer_members.user_id, auth.user.id))
    .limit(1);

  const hasOrganizer =
    Boolean(membership) || Boolean(auth.supportAccess);
  const workspaces = workspaceLinks(auth, hasOrganizer);
  const user = navUser(auth, undefined, membership?.role);

  return (
    <AppShell
      area="akun"
      workspaces={workspaces}
      sections={akunSections}
      user={user}
      workspace={{
        label: "Akun",
        name: auth.user.display_name,
        badge: user.roleLabel,
        badgeTone: "neutral",
      }}
    >
      {children}
    </AppShell>
  );
}
