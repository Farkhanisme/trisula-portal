import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  audit_logs,
  files,
  organizer_members,
  organizers,
  users,
} from "../../lib/db/schema";
import {
  LogoMimeError,
  LogoTooLargeError,
  ProfileOwnerRequiredError,
  updateOrganizerProfile,
  uploadOrganizerLogo,
} from "../../lib/organizer-profile";
import type { FileRow } from "../../lib/files";

const NOW = "2026-12-04T00:00:00.000Z";
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "owner",
      username: "profil.owner",
      password_hash: "scrypt$contoh",
      display_name: "Owner",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "admin",
      username: "profil.admin",
      password_hash: "scrypt$contoh",
      display_name: "Admin",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Awal",
    slug: "organizer-awal",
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

async function organizer() {
  const [row] = await db
    .select()
    .from(organizers)
    .where(eq(organizers.id, "o1"));
  return row;
}

async function audits(action: string) {
  return db.select().from(audit_logs).where(eq(audit_logs.action, action));
}

function fakeFileRow(id: string): FileRow {
  return {
    id,
    uploader_user_id: "owner",
    organizer_id: "o1",
    event_id: null,
    kind: "organizer_logo",
    telegram_chat_id: "1",
    telegram_message_id: "2",
    telegram_file_id: "file",
    telegram_file_unique_id: "unique",
    mime: "image/png",
    size_bytes: 10,
    sha256: "abc",
    created_at: NOW,
  };
}

describe("profil organizer", () => {
  test("admin tidak bisa mengubah profil", async () => {
    await expect(
      updateOrganizerProfile({
        organizerId: "o1",
        actorUserId: "admin",
        name: "Nama Baru",
        db,
      }),
    ).rejects.toThrow(ProfileOwnerRequiredError);

    expect((await organizer()).name).toBe("Organizer Awal");
    expect(await audits("organizer.profile_update")).toHaveLength(0);
  });

  test("owner mengubah profil dan menulis audit", async () => {
    await updateOrganizerProfile({
      organizerId: "o1",
      actorUserId: "owner",
      name: "Organizer Baru",
      description: "Deskripsi baru",
      contactName: "Kontak",
      contactPhone: "0812000000",
      contactEmail: "halo@contoh.id",
      db,
    });

    const row = await organizer();
    expect(row.name).toBe("Organizer Baru");
    expect(row.description).toBe("Deskripsi baru");
    expect(row.contact_name).toBe("Kontak");
    expect(row.contact_phone).toBe("0812000000");
    expect(row.contact_email).toBe("halo@contoh.id");

    const logs = await audits("organizer.profile_update");
    expect(logs).toHaveLength(1);
    expect(logs[0].organizer_id).toBe("o1");
    expect(logs[0].actor_user_id).toBe("owner");
  });

  test("logo lebih dari 2 MB ditolak sebelum upload", async () => {
    let called = false;

    await expect(
      uploadOrganizerLogo(
        {
          organizerId: "o1",
          actorUserId: "owner",
          bytes: new Uint8Array(MAX_LOGO_BYTES + 1),
          filename: "logo.png",
          mime: "image/png",
          db,
        },
        {
          saveFile: async () => {
            called = true;
            return fakeFileRow("f-besar");
          },
        },
      ),
    ).rejects.toThrow(LogoTooLargeError);

    expect(called).toBe(false);
    const rows = await db.select().from(files);
    expect(rows).toHaveLength(0);
    expect(await audits("organizer.logo_update")).toHaveLength(0);
  });

  test("MIME logo di luar daftar ditolak", async () => {
    let called = false;

    await expect(
      uploadOrganizerLogo(
        {
          organizerId: "o1",
          actorUserId: "owner",
          bytes: new Uint8Array(10),
          filename: "logo.txt",
          mime: "text/plain",
          db,
        },
        {
          saveFile: async () => {
            called = true;
            return fakeFileRow("f-teks");
          },
        },
      ),
    ).rejects.toThrow(LogoMimeError);

    expect(called).toBe(false);
  });

  test("admin tidak bisa mengunggah logo", async () => {
    await expect(
      uploadOrganizerLogo(
        {
          organizerId: "o1",
          actorUserId: "admin",
          bytes: new Uint8Array(10),
          filename: "logo.png",
          mime: "image/png",
          db,
        },
        { saveFile: async () => fakeFileRow("f-admin") },
      ),
    ).rejects.toThrow(ProfileOwnerRequiredError);
  });

  test("owner mengunggah logo: file tersimpan, logo_file_id diperbarui, audit tertulis", async () => {
    let receivedKind = "";

    await uploadOrganizerLogo(
      {
        organizerId: "o1",
        actorUserId: "owner",
        bytes: new Uint8Array(10),
        filename: "logo.png",
        mime: "image/png",
        db,
      },
      {
        saveFile: async (input) => {
          receivedKind = input.kind;
          return fakeFileRow("f-logo");
        },
      },
    );

    expect(receivedKind).toBe("organizer_logo");
    expect((await organizer()).logo_file_id).toBe("f-logo");

    const logs = await audits("organizer.logo_update");
    expect(logs).toHaveLength(1);
    expect(logs[0].organizer_id).toBe("o1");
    expect(logs[0].target_id).toBe("f-logo");
  });
});