import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members } from "@/lib/db/schema";
import { AppNav } from "@/components/nav/AppNav";
import { accountLinks, roleLabel } from "@/components/nav/roles";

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

  const hasOrganizer = Boolean(membership);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNav
        links={accountLinks(auth, hasOrganizer || Boolean(auth.supportAccess))}
        user={{
          displayName: auth.user.display_name,
          username: auth.user.username,
          roleLabel: roleLabel(auth, membership?.role),
        }}
      />
      <main>{children}</main>
    </div>
  );
}
