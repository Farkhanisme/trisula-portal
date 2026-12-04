import { and, eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, type Db } from "../db/client";
import { events, organizer_members, organizers } from "../db/schema";
import { canAccessOrganizer } from "../organizer-admin";
import {
  SESSION_COOKIE,
  getSessionUser,
  type SessionUser,
} from "./session";
import {
  SUPPORT_ACCESS_COOKIE,
  readSupportAccess,
  type SupportAccess,
} from "./support-access";

export const PASSWORD_CHANGE_PATH = "/akun/password";
const PASSWORD_CHANGE_ALLOWED = new Set([PASSWORD_CHANGE_PATH, "/keluar"]);

export class ForbiddenError extends Error {
  constructor(message = "Akses ditolak") {
    super(message);
    this.name = "ForbiddenError";
  }
}

export class SupportAccessReadOnlyError extends ForbiddenError {
  constructor() {
    super("Sesi dukungan hanya boleh membaca data");
    this.name = "SupportAccessReadOnlyError";
  }
}

export type AuthContext = SessionUser & {
  supportAccess: SupportAccess | null;
};

export type OrganizerContext = AuthContext & {
  organizerId: string;
  membership: {
    id: string;
    organizer_id: string;
    user_id: string;
    role: string;
    created_at: string;
  } | null;
  /** True when the access comes from a platform support cookie, not membership. */
  isSupport: boolean;
};

async function currentPathname(): Promise<string | undefined> {
  try {
    const requestHeaders = await headers();
    return requestHeaders.get("x-pathname") ?? undefined;
  } catch {
    return undefined;
  }
}

async function enforcePasswordChange(
  auth: AuthContext,
  pathname: string | undefined,
): Promise<void> {
  if (auth.user.must_change_password !== 1) {
    return;
  }

  const current = pathname ?? (await currentPathname());
  if (!current || !PASSWORD_CHANGE_ALLOWED.has(current)) {
    redirect(PASSWORD_CHANGE_PATH);
  }
}

/**
 * Load the current session plus any active support-access cookie.
 */
export async function getAuthContext(
  db?: Db,
): Promise<AuthContext | null> {
  const cookieStore = await cookies();
  const sessionUser = await getSessionUser(
    cookieStore.get(SESSION_COOKIE)?.value,
    db ?? getDb(),
  );

  if (!sessionUser) {
    return null;
  }

  return {
    ...sessionUser,
    supportAccess: readSupportAccess(
      cookieStore.get(SUPPORT_ACCESS_COOKIE)?.value,
    ),
  };
}

/**
 * Require a logged-in, active user. Enforces `must_change_password` on the
 * server, redirecting every page except the password change page and logout.
 */
export async function requireUser(
  pathname?: string,
  db?: Db,
): Promise<AuthContext> {
  const auth = await getAuthContext(db);
  if (!auth) {
    redirect("/masuk");
  }

  await enforcePasswordChange(auth, pathname);
  return auth;
}

export async function requirePlatformAdmin(
  pathname?: string,
  db?: Db,
): Promise<AuthContext> {
  const auth = await requireUser(pathname, db);
  if (auth.user.is_platform_admin !== 1) {
    redirect("/");
  }

  return auth;
}

/**
 * Resolve organizer access for a read. Platform support cookies are accepted
 * only for the organizer named in the signed cookie.
 */
export async function requireOrganizerMember(
  eventId?: string,
  pathname?: string,
  db?: Db,
): Promise<OrganizerContext> {
  const auth = await requireUser(pathname, db);
  const database = db ?? getDb();

  if (eventId) {
    const [event] = await database
      .select({
        organizer_id: events.organizer_id,
        organizer_status: organizers.status,
      })
      .from(events)
      .innerJoin(organizers, eq(events.organizer_id, organizers.id))
      .where(eq(events.id, eventId))
      .limit(1);

    if (!event) {
      throw new ForbiddenError("Event tidak ditemukan");
    }

    const isSupport = auth.supportAccess?.organizerId === event.organizer_id;
    if (!canAccessOrganizer(event.organizer_status, isSupport)) {
      throw new ForbiddenError("Organizer sedang ditangguhkan");
    }

    const [membership] = await database
      .select()
      .from(organizer_members)
      .where(
        and(
          eq(organizer_members.organizer_id, event.organizer_id),
          eq(organizer_members.user_id, auth.user.id),
        ),
      )
      .limit(1);

    if (membership) {
      return {
        ...auth,
        organizerId: event.organizer_id,
        membership,
        isSupport: false,
      };
    }

    if (isSupport) {
      return {
        ...auth,
        organizerId: event.organizer_id,
        membership: null,
        isSupport: true,
      };
    }

    throw new ForbiddenError("Anda bukan anggota penyelenggara event ini");
  }

  const [membership] = await database
    .select()
    .from(organizer_members)
    .where(eq(organizer_members.user_id, auth.user.id))
    .limit(1);

  if (membership) {
    const [organizer] = await database
      .select({ status: organizers.status })
      .from(organizers)
      .where(eq(organizers.id, membership.organizer_id))
      .limit(1);

    if (!organizer || !canAccessOrganizer(organizer.status, false)) {
      throw new ForbiddenError("Organizer sedang ditangguhkan");
    }

    return {
      ...auth,
      organizerId: membership.organizer_id,
      membership,
      isSupport: false,
    };
  }

  if (auth.supportAccess) {
    return {
      ...auth,
      organizerId: auth.supportAccess.organizerId,
      membership: null,
      isSupport: true,
    };
  }

  throw new ForbiddenError("Anda belum tergabung dalam penyelenggara");
}

/**
 * Resolve organizer access for a mutation. Support sessions are always
 * rejected, even when the signed cookie is valid (Spec §5.2).
 */
export async function requireOrganizerMutation(
  eventId?: string,
  pathname?: string,
  db?: Db,
): Promise<OrganizerContext> {
  const context = await requireOrganizerMember(eventId, pathname, db);
  if (context.isSupport) {
    throw new SupportAccessReadOnlyError();
  }

  return context;
}

/**
 * Require the organizer owner role for owner-only actions. Support access can
 * never satisfy ownership.
 */
export async function requireEventOwner(
  eventId: string,
  pathname?: string,
  db?: Db,
): Promise<OrganizerContext> {
  const context = await requireOrganizerMember(eventId, pathname, db);
  if (context.isSupport || context.membership?.role !== "owner") {
    throw new ForbiddenError("Aksi ini hanya untuk owner penyelenggara");
  }

  return context;
}
