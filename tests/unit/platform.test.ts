import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { verifyPassword } from "../../lib/auth/password";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  audit_logs,
  event_age_categories,
  events,
  organizer_members,
  organizers,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  approveOrganizer,
  canAccessOrganizer,
  getPlatformSummary,
  reactivateOrganizer,
  resetUserPassword,
  suspendOrganizer,
} from "../../lib/organizer-admin";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);
  await seed();
});

async function seed() {
  await db.insert(users).values([
    {
      id: "admin",
      username: "admin.platform",
      password_hash: "scrypt$contoh",
      display_name: "Admin Platform",
      is_platform_admin: 1,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "owner",
      username: "owner.pending",
      password_hash: "scrypt$contoh",
      display_name: "Owner Pending",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "atlet",
      username: "atlet.satu",
      password_hash: "scrypt$contoh",
      display_name: "Atlet Satu",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values([
    {
      id: "o-pending",
      name: "Organizer Pending",
      slug: "organizer-pending",
      status: "pending",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "o-approved",
      name: "Organizer Approved",
      slug: "organizer-approved",
      status: "approved",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "o-suspended",
      name: "Organizer Suspended",
      slug: "organizer-suspended",
      status: "suspended",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizer_members).values({
    id: "m1",
    organizer_id: "o-pending",
    user_id: "owner",
    role: "owner",
    created_at: NOW,
  });

  await db.insert(events).values([
    {
      id: "e-published",
      organizer_id: "o-approved",
      slug: "event-published",
      name: "Event Publik",
      status: "published",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "e-draft",
      organizer_id: "o-approved",
      slug: "event-draft",
      name: "Event Draft",
      status: "draft",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(event_age_categories).values({
    id: "ac1",
    event_id: "e-published",
    name: "Dewasa",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(athlete_profiles).values({
    id: "a1",
    user_id: "atlet",
    nik: "1234567890123456",
    nama: "Atlet Satu",
    jenkel: "Putra",
    ttl: "Jakarta, 01-01-2010",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(submissions).values({
    id: "s1",
    event_id: "e-published",
    user_id: "atlet",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(registrations).values({
    id: "r1",
    submission_id: "s1",
    event_id: "e-published",
    athlete_profile_id: "a1",
    snapshot_nama: "Atlet Satu",
    snapshot_nik: "1234567890123456",
    snapshot_jenkel: "Putra",
    created_at: NOW,
    updated_at: NOW,
  });
}

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

describe("aksi platform admin", () => {
  test("approve mengubah status dan menulis audit", async () => {
    await approveOrganizer("o-pending", { actorUserId: "admin", db });

    const [organizer] = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, "o-pending"));
    expect(organizer.status).toBe("approved");
    expect(organizer.approved_by).toBe("admin");
    expect(organizer.approved_at).not.toBeNull();

    const rows = await audits("organizer.approve");
    expect(rows).toHaveLength(1);
    expect(rows[0].actor_user_id).toBe("admin");
    expect(rows[0].organizer_id).toBe("o-pending");
  });

  test("suspend mewajibkan alasan dan memblokir akses organizer", async () => {
    await expect(
      suspendOrganizer("o-approved", "   ", {
        actorUserId: "admin",
        db,
      }),
    ).rejects.toThrow(/alasan/i);

    await suspendOrganizer("o-approved", "Bukti palsu", {
      actorUserId: "admin",
      db,
    });

    const [organizer] = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, "o-approved"));
    expect(organizer.status).toBe("suspended");
    expect(organizer.suspended_reason).toBe("Bukti palsu");
    expect(canAccessOrganizer("suspended", false)).toBe(false);
    expect(canAccessOrganizer("suspended", true)).toBe(true);

    const rows = await audits("organizer.suspend");
    expect(rows).toHaveLength(1);
    expect(rows[0].meta_json).toContain("Bukti palsu");
  });

  test("reactivate mengembalikan status approved dan menulis audit", async () => {
    await db
      .update(organizers)
      .set({ status: "suspended", suspended_reason: "Sementara" })
      .where(eq(organizers.id, "o-suspended"));

    await reactivateOrganizer("o-suspended", { actorUserId: "admin", db });

    const [organizer] = await db
      .select()
      .from(organizers)
      .where(eq(organizers.id, "o-suspended"));
    expect(organizer.status).toBe("approved");
    expect(organizer.suspended_reason).toBeNull();

    const rows = await audits("organizer.reactivate");
    expect(rows).toHaveLength(1);
  });

  test("reset password menghasilkan password sementara dan must_change_password=1", async () => {
    const result = await resetUserPassword("owner", {
      actorUserId: "admin",
      db,
    });

    expect(result.temporaryPassword.length).toBeGreaterThanOrEqual(10);

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, "owner"));
    expect(user.must_change_password).toBe(1);
    expect(await verifyPassword(result.temporaryPassword, user.password_hash)).toBe(
      true,
    );

    const rows = await audits("user.reset_password");
    expect(rows).toHaveLength(1);
    expect(rows[0].target_id).toBe("owner");
  });

  test("ringkasan menghitung status organizer, event aktif, dan pendaftaran terbaru", async () => {
    const summary = await getPlatformSummary(db);

    expect(summary.organizerCounts).toEqual({
      pending: 1,
      approved: 1,
      suspended: 1,
    });
    expect(summary.activeEvents).toBe(1);
    expect(summary.recentRegistrations).toHaveLength(1);
    expect(summary.recentRegistrations[0].eventName).toBe("Event Publik");
    expect(summary.recentRegistrations[0].snapshotNama).toBe("Atlet Satu");
  });
});
