import { eq } from "drizzle-orm";
import type { ReactNode } from "react";
import { getAuthContext } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { organizer_members } from "@/lib/db/schema";
import { AppNav, type NavLink } from "@/components/nav/AppNav";
import { accountLinks, roleLabel } from "@/components/nav/roles";

export default async function PublicLayout({
  children,
}: {
  children: ReactNode;
}) {
  const auth = await getAuthContext();
  let links: NavLink[] = [
    { href: "/", label: "Beranda" },
    { href: "/event", label: "Event" },
  ];
  let user = null;

  if (auth) {
    const db = getDb();
    const [membership] = await db
      .select()
      .from(organizer_members)
      .where(eq(organizer_members.user_id, auth.user.id))
      .limit(1);

    links = [
      { href: "/event", label: "Event" },
      ...accountLinks(auth, Boolean(membership) || Boolean(auth.supportAccess)),
    ];
    user = {
      displayName: auth.user.display_name,
      username: auth.user.username,
      roleLabel: roleLabel(auth, membership?.role),
    };
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppNav links={links} user={user} />
      <main>{children}</main>
    </div>
  );
}
