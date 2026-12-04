import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { verifyPassword } from "../../lib/auth/password";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { audit_logs, organizer_members, organizers, sessions, users } from "../../lib/db/schema";
import {
  StaffOwnerRequiredError,
  createStaff,
  removeStaff,
  resetStaffPassword,
} from "../../lib/staff";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "owner",
      username: "organizer.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "admin",
      username: "organizer.admin",
      password_hash: "scrypt$contoh",
      display_name: "Admin",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Contoh",
    slug: "organizer-contoh",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(organizer_members).values([
    {
      id: "m-owner",
      organizer_id: "o1",
      user_id: "owner",
      role: "owner",
      created_at: NOW,
    },
    {
      id: "m-admin",
      organizer_id: "o1",
      user_id: "admin",
      role: "admin",
      created_at: NOW,
    },
  ]);
});

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

describe("manajemen staf", () => {
  test("owner membuat staf dengan must_change_password=1 dan menulis audit", async () => {
    const result = await createStaff({
      organizerId: "o1",
      actorUserId: "owner",
      username: "staf.satu",
      displayName: "Staf Satu",
      password: "awal12345",
      db,
    });

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, result.userId));
    expect(user.username).toBe("staf.satu");
    expect(user.must_change_password).toBe(1);
    expect(user.status).toBe("active");
    expect(await verifyPassword("awal12345", user.password_hash)).toBe(true);

    const [membership] = await db
      .select()
      .from(organizer_members)
      .where(eq(organizer_members.user_id, result.userId));
    expect(membership.organizer_id).toBe("o1");
    expect(membership.role).toBe("admin");

    const rows = await audits("staff.create");
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBe("owner");
    expect(rows[0].organizer_id).toBe("o1");
    expect(rows[0].target_id).toBe(result.userId);
  });

  test("bukan owner ditolak dan tidak menulis data", async () => {
    await expect(
      createStaff({
        organizerId: "o1",
        actorUserId: "admin",
        username: "staf.dua",
        displayName: "Staf Dua",
        password: "awal12345",
        db,
      }),
    ).rejects.toThrow(StaffOwnerRequiredError);

    const rows = await audits("staff.create");
    expect(rows).toHaveLength(0);

    const staff = await db
      .select()
      .from(users)
      .where(eq(users.username, "staf.dua"));
    expect(staff).toHaveLength(0);
  });

  test("reset password staf menghasilkan password sementara dan menghapus sesi", async () => {
    const created = await createStaff({
      organizerId: "o1",
      actorUserId: "owner",
      username: "staf.tiga",
      displayName: "Staf Tiga",
      password: "awal12345",
      db,
    });

    await db.insert(sessions).values({
      id: "s-staf",
      user_id: created.userId,
      token_hash: "hash-staf",
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      created_at: NOW,
      last_seen_at: NOW,
    });

    const result = await resetStaffPassword(created.userId, {
      actorUserId: "owner",
      db,
    });

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, created.userId));
    expect(user.must_change_password).toBe(1);
    expect(
      await verifyPassword(result.temporaryPassword, user.password_hash),
    ).toBe(true);

    const remaining = await db
      .select()
      .from(sessions)
      .where(eq(sessions.user_id, created.userId));
    expect(remaining).toHaveLength(0);

    const rows = await audits("user.reset_password");
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBe("owner");
    expect(rows[0].target_id).toBe(created.userId);
  });

  test("reset oleh admin biasa ditolak", async () => {
    const created = await createStaff({
      organizerId: "o1",
      actorUserId: "owner",
      username: "staf.empat",
      displayName: "Staf Empat",
      password: "awal12345",
      db,
    });

    await expect(
      resetStaffPassword(created.userId, { actorUserId: "admin", db }),
    ).rejects.toThrow(StaffOwnerRequiredError);
  });

  test("owner menghapus staf: membership hilang, akun nonaktif, sesi dicabut", async () => {
    const created = await createStaff({
      organizerId: "o1",
      actorUserId: "owner",
      username: "staf.lima",
      displayName: "Staf Lima",
      password: "awal12345",
      db,
    });

    await db.insert(sessions).values({
      id: "s-staf2",
      user_id: created.userId,
      token_hash: "hash-staf2",
      expires_at: new Date(Date.now() + 3_600_000).toISOString(),
      created_at: NOW,
      last_seen_at: NOW,
    });

    await removeStaff(created.userId, { actorUserId: "owner", db });

    const members = await db
      .select()
      .from(organizer_members)
      .where(eq(organizer_members.user_id, created.userId));
    expect(members).toHaveLength(0);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, created.userId));
    expect(user.status).not.toBe("active");

    const remaining = await db
      .select()
      .from(sessions)
      .where(eq(sessions.user_id, created.userId));
    expect(remaining).toHaveLength(0);

    const rows = await audits("staff.remove");
    expect(rows).toHaveLength(1);
    expect(rows[0].target_id).toBe(created.userId);
  });

  test("staf yang sudah dihapus tidak bisa mengelola staf", async () => {
    const created = await createStaff({
      organizerId: "o1",
      actorUserId: "owner",
      username: "staf.enam",
      displayName: "Staf Enam",
      password: "awal12345",
      db,
    });

    await removeStaff(created.userId, { actorUserId: "owner", db });

    await expect(
      createStaff({
        organizerId: "o1",
        actorUserId: created.userId,
        username: "staf.tujuh",
        displayName: "Staf Tujuh",
        password: "awal12345",
        db,
      }),
    ).rejects.toThrow(StaffOwnerRequiredError);
  });
});
