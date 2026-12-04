import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { hashPassword } from "../auth/password";
import { getDb, type Db } from "../db/client";
import { organizer_members, organizers, users } from "../db/schema";

export class OrganizerNotApprovedError extends Error {
  constructor(message = "Organizer belum disetujui") {
    super(message);
    this.name = "OrganizerNotApprovedError";
  }
}

/**
 * Lowercase, punctuation-free slug base from an organizer name.
 */
export function slugifyOrganizerName(name: string): string {
  const base = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);

  return base || "penyelenggara";
}

async function slugExists(slug: string, db: Db): Promise<boolean> {
  const [row] = await db
    .select({ id: organizers.id })
    .from(organizers)
    .where(eq(organizers.slug, slug))
    .limit(1);

  return Boolean(row);
}

async function nextAvailableSlug(name: string, db: Db): Promise<string> {
  const base = slugifyOrganizerName(name);

  for (let suffix = 1; suffix <= 3; suffix += 1) {
    const candidate = suffix === 1 ? base : `${base}-${suffix}`;
    if (!(await slugExists(candidate, db))) {
      return candidate;
    }
  }

  return `${base}-${ulid().slice(-6).toLowerCase()}`;
}

function isSlugConflict(error: unknown): boolean {
  const parts: string[] = [];
  let current: unknown = error;

  while (current instanceof Error) {
    parts.push(current.message);
    current = (current as { cause?: unknown }).cause;
  }

  return parts.some((message) =>
    message.includes("UNIQUE constraint failed: organizers.slug"),
  );
}

export type CreateOrganizerAccountInput = {
  username: string;
  password: string;
  displayName: string;
  phone?: string | null;
  organizerName: string;
  db?: Db;
};

/**
 * Create a registrant account, a `pending` organizer, and its owner membership.
 * The batch is retried up to 3 times if the generated slug collides; the unique
 * index on `organizers.slug` is the final guard.
 */
export async function createOrganizerAccount(
  input: CreateOrganizerAccountInput,
): Promise<{ userId: string; organizerId: string; slug: string }> {
  const db = input.db ?? getDb();
  const now = new Date().toISOString();
  const userId = ulid();
  const organizerId = ulid();
  const passwordHash = await hashPassword(input.password);

  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = await nextAvailableSlug(input.organizerName, db);

    try {
      await db.batch([
        db.insert(users).values({
          id: userId,
          username: input.username,
          password_hash: passwordHash,
          display_name: input.displayName,
          contact_phone: input.phone ?? null,
          is_platform_admin: 0,
          must_change_password: 0,
          status: "active",
          created_at: now,
          updated_at: now,
        }),
        db.insert(organizers).values({
          id: organizerId,
          name: input.organizerName,
          slug,
          contact_name: input.displayName,
          contact_phone: input.phone ?? null,
          status: "pending",
          created_at: now,
          updated_at: now,
        }),
        db.insert(organizer_members).values({
          id: ulid(),
          organizer_id: organizerId,
          user_id: userId,
          role: "owner",
          created_at: now,
        }),
      ]);

      return { userId, organizerId, slug };
    } catch (error) {
      if (!isSlugConflict(error)) {
        throw error;
      }
      lastError = error;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal membuat slug organizer yang unik");
}

/**
 * Guard used by event creation: only approved organizers may proceed.
 */
export async function assertOrganizerApproved(
  organizerId: string,
  db: Db = getDb(),
): Promise<typeof organizers.$inferSelect> {
  const [organizer] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, organizerId))
    .limit(1);

  if (!organizer || organizer.status !== "approved") {
    throw new OrganizerNotApprovedError();
  }

  return organizer;
}
