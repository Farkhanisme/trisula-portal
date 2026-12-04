import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { organizer_members, organizers, users } from "../../lib/db/schema";
import {
  OrganizerNotApprovedError,
  assertOrganizerApproved,
  createOrganizerAccount,
  slugifyOrganizerName,
} from "../../lib/validation/organizer";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
});

async function create(
  username: string,
  organizerName = "Organizer Contoh!",
) {
  return createOrganizerAccount({
    username,
    password: "rahasia123",
    displayName: `Pemilik ${username}`,
    phone: "08123456789",
    organizerName,
    db,
  });
}

describe("registrasi penyelenggara", () => {
  test("membuat user, organizer pending, dan membership owner dalam satu batch", async () => {
    const result = await create("owner.satu");

    const [organizer] = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, result.organizerId));
    expect(organizer.status).toBe("pending");
    expect(organizer.name).toBe("Organizer Contoh!");
    expect(organizer.slug).toBe("organizer-contoh");

    const [membership] = await db
      .select()
      .from(organizer_members)
      .where(eq(organizer_members.user_id, result.userId));
    expect(membership.role).toBe("owner");
    expect(membership.organizer_id).toBe(result.organizerId);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, result.userId));
    expect(user.username).toBe("owner.satu");
    expect(user.password_hash.startsWith("scrypt$")).toBe(true);
  });

  test("organizer pending tidak bisa membuat event sampai disetujui", async () => {
    const result = await create("owner.dua");

    await expect(assertOrganizerApproved(result.organizerId, db)).rejects.toThrow(
      OrganizerNotApprovedError,
    );

    await db
      .update(organizers)
      .set({ status: "approved" })
      .where(eq(organizers.id, result.organizerId));

    const approved = await assertOrganizerApproved(result.organizerId, db);
    expect(approved.status).toBe("approved");
  });

  test("nama organizer sama menghasilkan slug unik berurutan", async () => {
    const first = await create("owner.tiga");
    const second = await create("owner.empat");
    const third = await create("owner.lima");
    const fourth = await create("owner.enam");

    expect(first.slug).toBe("organizer-contoh");
    expect(second.slug).toBe("organizer-contoh-2");
    expect(third.slug).toBe("organizer-contoh-3");
    expect(fourth.slug).not.toBe(first.slug);
    expect(fourth.slug).not.toBe(second.slug);
    expect(fourth.slug).not.toBe(third.slug);

    const rows = await db.select({ slug: organizers.slug }).from(organizers);
    expect(new Set(rows.map((row) => row.slug)).size).toBe(4);
  });

  test("slugify menormalkan nama dan memberi fallback", () => {
    expect(slugifyOrganizerName("  Kejuaraan Trisula!! ")).toBe(
      "kejuaraan-trisula",
    );
    expect(slugifyOrganizerName("A_B  C")).toBe("a-b-c");
    expect(slugifyOrganizerName("!!!")).toBe("penyelenggara");
  });
});
