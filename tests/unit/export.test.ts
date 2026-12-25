import { beforeEach, describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import sharp from "sharp";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  audit_logs,
  event_age_categories,
  event_exports,
  event_seni_categories,
  event_tanding_classes,
  events,
  files,
  invoices,
  organizers,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  ExportTooLargeError,
  MAX_PACKAGE_BYTES,
  assertPackageSize,
  buildExportPackage,
  recordExport,
} from "../../lib/export/package";
import { sha256Hex } from "../../lib/export/manifest";
import { ExportValidationError } from "../../lib/export/validate";

const NOW = "2026-06-01T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values({
    id: "u1",
    username: "ekspor.satu",
    password_hash: "scrypt$contoh",
    display_name: "Pendaftar",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(athlete_profiles).values({
    id: "dummy",
    user_id: "u1",
    nik: "9999999999999999",
    nama: "Profil Dummy",
    jenkel: "Putra",
    ttl: "Bandung, 01-01-2010",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer Ekspor",
    slug: "organizer-ekspor",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-ekspor",
    name: "Event Ekspor",
    status: "registration_closed",
    fee_per_entry: 100000,
    event_date: "2026-08-17",
    event_end_date: "2026-08-18",
    timezone: "Asia/Jakarta",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(event_age_categories).values({
    id: "ac1",
    event_id: "e1",
    name: "Dewasa",
    order_index: 0,
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(event_tanding_classes).values({
    id: "c1",
    event_id: "e1",
    age_category_id: "ac1",
    jenkel: "Putra",
    name: "Kelas A",
    created_at: NOW,
    updated_at: NOW,
  });
  await db.insert(event_seni_categories).values({
    id: "s2",
    event_id: "e1",
    age_category_id: "ac1",
    jenkel: "Putra",
    name: "Seni Beregu",
    kategori_seni: "BEREGU",
    team_size: 3,
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(submissions).values([
    {
      id: "s1",
      event_id: "e1",
      user_id: "u1",
      status: "completed",
      team_name: "Tim Garuda",
      submitted_at: NOW,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "s2",
      event_id: "e1",
      user_id: "u1",
      status: "submitted",
      submitted_at: NOW,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);
  await db.insert(invoices).values([
    {
      id: "i1",
      submission_id: "s1",
      number: "INV/event-ekspor/1",
      amount: 200000,
      status: "paid",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "i2",
      submission_id: "s2",
      number: "INV/event-ekspor/2",
      amount: 100000,
      status: "unpaid",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(registrations).values([
    {
      id: "r1",
      submission_id: "s1",
      event_id: "e1",
      athlete_profile_id: "dummy",
      snapshot_nama: "Atlet Tanding",
      snapshot_nik: "1111111111111111",
      snapshot_jenkel: "Putra",
      snapshot_ttl: "Bandung",
      snapshot_tanggal_lahir: "2010-01-01",
      snapshot_sekolah: "SMP 1",
      snapshot_kontingen: "Kontingen A",
      snapshot_kelas_sekolah: null,
      status: "verified",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "r2",
      submission_id: "s1",
      event_id: "e1",
      athlete_profile_id: "dummy",
      snapshot_nama: "Tim Seni",
      snapshot_nik: "2222222222222222",
      snapshot_jenkel: "Putra",
      snapshot_ttl: "Jakarta",
      snapshot_tanggal_lahir: "2001-02-03",
      snapshot_kontingen: "Kontingen A",
      snapshot_kelas_sekolah: null,
      status: "verified",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "r3",
      submission_id: "s2",
      event_id: "e1",
      athlete_profile_id: "dummy",
      snapshot_nama: "Belum Lunas",
      snapshot_nik: "3333333333333333",
      snapshot_jenkel: "Putra",
      status: "submitted",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(registration_entries).values([
    {
      id: "en1",
      registration_id: "r1",
      discipline: "tanding",
      tanding_class_id: "c1",
      snapshot_category_name: "Kelas A",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "en2",
      registration_id: "r2",
      discipline: "seni",
      seni_category_id: "s2",
      snapshot_category_name: "Seni Beregu",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "en3",
      registration_id: "r3",
      discipline: "tanding",
      tanding_class_id: "c1",
      snapshot_category_name: "Kelas A",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(registration_entry_members).values([
    {
      id: "m1",
      entry_id: "en2",
      athlete_profile_id: "dummy",
      position: 1,
      snapshot_nama: "Anggota Satu",
      snapshot_nik: "4444444444444444",
    },
    {
      id: "m2",
      entry_id: "en2",
      athlete_profile_id: "dummy",
      position: 2,
      snapshot_nama: "Anggota Dua",
      snapshot_nik: "5555555555555555",
    },
    {
      id: "m3",
      entry_id: "en2",
      athlete_profile_id: "dummy",
      position: 3,
      snapshot_nama: "Anggota Tiga",
      snapshot_nik: "6666666666666666",
    },
  ]);
});

function baseCounts(result: Awaited<ReturnType<typeof buildExportPackage>>) {
  return result.counts;
}

describe("paket ekspor", () => {
  test("hanya verified+paid, isi ZIP lengkap, dan hash manifest cocok", async () => {
    const result = await buildExportPackage("e1", "u1", { db, now: new Date(NOW) });

    expect(baseCounts(result).tanding_rows).toBe(1);
    expect(baseCounts(result).seni_rows).toBe(1);
    expect(result.version).toBe(1);

    const zip = await JSZip.loadAsync(result.zip);
    expect(zip.file("manifest.json")).not.toBeNull();
    expect(zip.file("event.json")).not.toBeNull();
    expect(zip.file("config.json")).not.toBeNull();
    expect(zip.file("atlet_tanding.xlsx")).not.toBeNull();
    expect(zip.file("atlet_seni.xlsx")).not.toBeNull();

    const manifest = JSON.parse(
      await zip.file("manifest.json")!.async("string"),
    );
    expect(manifest.schema_version).toBe(2);
    expect(manifest.portal_version).toBe("1.3.0");
    expect(manifest.export_version).toBe(1);
    expect(manifest.counts.tanding_rows).toBe(1);

    for (const file of manifest.files) {
      const bytes = await zip.file(file.path)!.async("uint8array");
      expect(sha256Hex(bytes)).toBe(file.sha256);
    }
  });

  test("NIK ditulis sebagai teks dan baris tim ber-NIK kosong", async () => {
    const result = await buildExportPackage("e1", "u1", { db, now: new Date(NOW) });
    const zip = await JSZip.loadAsync(result.zip);

    const tandingBook = new ExcelJS.Workbook();
    await tandingBook.xlsx.load(
      Buffer.from(await zip.file("atlet_tanding.xlsx")!.async("uint8array")),
    );
    const tandingSheet = tandingBook.getWorksheet("Atlet")!;
    expect(tandingSheet.getRow(2).getCell(7).value).toBe("1111111111111111");
    expect(tandingSheet.getRow(2).getCell(8).value).toBe(
      "Bandung, 01-01-2010",
    );

    const seniBook = new ExcelJS.Workbook();
    await seniBook.xlsx.load(
      Buffer.from(await zip.file("atlet_seni.xlsx")!.async("uint8array")),
    );
    const seniSheet = seniBook.getWorksheet("Atlet")!;
    const nikCell = seniSheet.getRow(2).getCell(6).value;
    expect(nikCell === null || nikCell === "").toBe(true);
    expect(seniSheet.getRow(2).getCell(1).value).toBe("Tim Garuda");
    expect(seniSheet.getRow(2).getCell(7).value).toBe("Jakarta, 03-02-2001");
    expect(seniSheet.getRow(2).getCell(11).value).toBe("Tim Garuda");
    expect(seniSheet.getRow(2).getCell(13).value).toBe("4444444444444444");
  });

  test("recordExport menaikkan versi dan menolak versi basi", async () => {
    const first = await buildExportPackage("e1", "u1", { db, now: new Date(NOW) });

    const recorded = await recordExport({
      eventId: "e1",
      expectedVersion: 0,
      version: first.version,
      fileName: first.fileName,
      counts: first.counts,
      sha256: first.sha256,
      actorId: "u1",
      db,
      now: new Date(NOW),
    });
    expect(recorded).toBe(true);

    const [event] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(event.last_export_version).toBe(1);
    expect(await db.select().from(event_exports)).toHaveLength(1);

    const audit = await db
      .select()
      .from(audit_logs)
      .where(eq(audit_logs.action, "export.create"));
    expect(audit).toHaveLength(1);

    const stale = await recordExport({
      eventId: "e1",
      expectedVersion: 0,
      version: 1,
      fileName: first.fileName,
      counts: first.counts,
      sha256: first.sha256,
      actorId: "u1",
      db,
      now: new Date(NOW),
    });
    expect(stale).toBe(false);
    expect(await db.select().from(event_exports)).toHaveLength(1);

    const [after] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(after.last_export_version).toBe(1);
  });

  test("gagal membangun ZIP tidak menaikkan versi", async () => {
    await db.insert(files).values({
      id: "f-logo",
      event_id: "e1",
      kind: "event_logo",
      telegram_chat_id: "1",
      telegram_message_id: "1",
      telegram_file_id: "file",
      mime: "image/png",
      size_bytes: 10,
      sha256: "sha",
      created_at: NOW,
    });
    await db.update(events).set({ logo_file_id: "f-logo" }).where(eq(events.id, "e1"));

    await expect(
      buildExportPackage("e1", "u1", {
        db,
        now: new Date(NOW),
        downloadLogo: async () => new Uint8Array([1, 2, 3]),
        compressLogo: async () => {
          throw new Error("compress gagal");
        },
      }),
    ).rejects.toThrow("compress gagal");

    const [event] = await db.select().from(events).where(eq(events.id, "e1"));
    expect(event.last_export_version).toBe(0);
  });

  test("logo besar dikompres menjadi maksimal 512 KB", async () => {
    const raw = randomBytes(900 * 900 * 3);
    const png = await sharp(raw, {
      raw: { width: 900, height: 900, channels: 3 },
    })
      .png()
      .toBuffer();
    expect(png.byteLength).toBeGreaterThan(512 * 1024);

    await db.insert(files).values({
      id: "f-big",
      event_id: "e1",
      kind: "event_logo",
      telegram_chat_id: "1",
      telegram_message_id: "1",
      telegram_file_id: "file",
      mime: "image/png",
      size_bytes: png.byteLength,
      sha256: "sha",
      created_at: NOW,
    });
    await db.update(events).set({ logo_file_id: "f-big" }).where(eq(events.id, "e1"));

    const result = await buildExportPackage("e1", "u1", {
      db,
      now: new Date(NOW),
      downloadLogo: async () => new Uint8Array(png),
    });

    const zip = await JSZip.loadAsync(result.zip);
    const logoFile = Object.keys(zip.files).find((name) =>
      name.startsWith("logo."),
    );
    expect(logoFile).toBeDefined();
    const logoBytes = await zip.file(logoFile!)!.async("uint8array");
    expect(logoBytes.byteLength).toBeLessThanOrEqual(512 * 1024);
  });

  test("paket lebih dari 4 MB ditolak", () => {
    expect(() => assertPackageSize(new Uint8Array(MAX_PACKAGE_BYTES + 1))).toThrow(
      /4 MB/,
    );
  });
});

test(
  "kapasitas 5000 baris tanding + 5000 seni tetap <= 4 MB",
  async () => {
    await db.insert(event_seni_categories).values({
      id: "s1",
      event_id: "e1",
      age_category_id: "ac1",
      jenkel: "Putra",
      name: "Seni Tunggal",
      kategori_seni: "TUNGGAL",
      team_size: 1,
      created_at: NOW,
      updated_at: NOW,
    });

    for (let offset = 0; offset < 5000; offset += 250) {
      const registrationsBatch = [];
      const entriesBatch = [];
      for (let index = offset; index < Math.min(offset + 250, 5000); index += 1) {
        const registrationId = `bulk-reg-${index}`;
        registrationsBatch.push({
          id: registrationId,
          submission_id: "s1",
          event_id: "e1",
          athlete_profile_id: "dummy",
          snapshot_nama: `Atlet Bulk ${index}`,
          snapshot_nik: String(1000000000000000 + index),
          snapshot_jenkel: "Putra",
          snapshot_kontingen: "Kontingen Bulk",
          status: "verified",
          created_at: NOW,
          updated_at: NOW,
        });
        entriesBatch.push({
          id: `bulk-t-${index}`,
          registration_id: registrationId,
          discipline: "tanding",
          tanding_class_id: "c1",
          snapshot_category_name: "Kelas A",
          snapshot_age_category: "Dewasa",
          snapshot_jenkel: "Putra",
          fee_amount: 100000,
          created_at: NOW,
          updated_at: NOW,
        });
        entriesBatch.push({
          id: `bulk-s-${index}`,
          registration_id: registrationId,
          discipline: "seni",
          seni_category_id: "s1",
          snapshot_category_name: "Seni Tunggal",
          snapshot_age_category: "Dewasa",
          snapshot_jenkel: "Putra",
          fee_amount: 100000,
          created_at: NOW,
          updated_at: NOW,
        });
      }
      await db.insert(registrations).values(registrationsBatch);
      await db.insert(registration_entries).values(entriesBatch);
    }

    const result = await buildExportPackage("e1", "u1", { db, now: new Date(NOW) });
    expect(result.counts.tanding_rows).toBeGreaterThanOrEqual(5000);
    expect(result.counts.seni_rows).toBeGreaterThanOrEqual(5000);
    expect(result.zip.byteLength).toBeLessThanOrEqual(MAX_PACKAGE_BYTES);
  },
  120_000,
);

test("paket yang dipaksa >4 MB ditolak dan versi tidak naik", async () => {
  await expect(
    buildExportPackage("e1", "u1", {
      db,
      now: new Date(NOW),
      extraFiles: [
        { path: "bloat.xlsx", bytes: new Uint8Array(randomBytes(MAX_PACKAGE_BYTES + 1)) },
      ],
    }),
  ).rejects.toThrow(ExportTooLargeError);

  const [event] = await db.select().from(events).where(eq(events.id, "e1"));
  expect(event.last_export_version).toBe(0);
});

describe("validasi ekspor v2", () => {
  async function activateUsiaDini() {
    await db
      .update(event_age_categories)
      .set({ name: "Usia Dini", pool_enabled: 1 })
      .where(eq(event_age_categories.id, "ac1"));
    await db
      .update(events)
      .set({ seni_mode: "single" })
      .where(eq(events.id, "e1"));
    await db
      .update(registration_entries)
      .set({ snapshot_age_category: "Usia Dini" })
      .where(eq(registration_entries.id, "en1"));
    await db
      .update(registrations)
      .set({ snapshot_kelas_sekolah: 5 })
      .where(eq(registrations.id, "r1"));
  }

  test("menulis pool_enabled dan kelas_sekolah serta menormalkan teks null", async () => {
    await activateUsiaDini();
    await db
      .update(events)
      .set({
        description: null,
        venue: null,
        city: null,
        contact_name: null,
        contact_phone: null,
      })
      .where(eq(events.id, "e1"));

    const result = await buildExportPackage("e1", "u1", {
      db,
      now: new Date(NOW),
    });
    const zip = await JSZip.loadAsync(result.zip);
    const config = JSON.parse(await zip.file("config.json")!.async("string"));
    expect(config.age_categories[0].pool_enabled).toBe(true);
    const eventJson = JSON.parse(await zip.file("event.json")!.async("string"));
    expect(eventJson.description).toBe("");
    expect(eventJson.location).toBe("");
    expect(eventJson.city).toBe("");
    expect(eventJson.contact_name).toBe("");
    expect(eventJson.contact_phone).toBe("");

    const book = new ExcelJS.Workbook();
    await book.xlsx.load(
      Buffer.from(await zip.file("atlet_tanding.xlsx")!.async("uint8array")),
    );
    const sheet = book.getWorksheet("Atlet")!;
    expect(sheet.getRow(1).getCell(11).value).toBe("kelas_sekolah");
    expect(Number(sheet.getRow(2).getCell(11).value)).toBe(5);
  });

  test("menolak kontingen kosong", async () => {
    await db
      .update(registrations)
      .set({ snapshot_kontingen: null })
      .where(eq(registrations.id, "r1"));

    await expect(
      buildExportPackage("e1", "u1", { db, now: new Date(NOW) }),
    ).rejects.toBeInstanceOf(ExportValidationError);
    try {
      await buildExportPackage("e1", "u1", { db, now: new Date(NOW) });
    } catch (error) {
      expect((error as ExportValidationError).errors[0].sheet).toBe("atlet_tanding");
      expect((error as ExportValidationError).errors[0].pesan).toContain("Kontingen");
    }
  });

  test("menolak kelas sekolah di luar rentang kategori", async () => {
    await activateUsiaDini();
    await db
      .update(registrations)
      .set({ snapshot_kelas_sekolah: 7 })
      .where(eq(registrations.id, "r1"));

    await expect(
      buildExportPackage("e1", "u1", { db, now: new Date(NOW) }),
    ).rejects.toThrow(/Kelas sekolah/);
  });

  test("menolak nama tim ganda pada kategori seni yang sama", async () => {
    await db.insert(submissions).values({
      id: "s3",
      event_id: "e1",
      user_id: "u1",
      status: "completed",
      team_name: "Tim Garuda",
      submitted_at: NOW,
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(invoices).values({
      id: "i3",
      submission_id: "s3",
      number: "INV/event-ekspor/3",
      amount: 100000,
      status: "paid",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registrations).values({
      id: "r2b",
      submission_id: "s3",
      event_id: "e1",
      athlete_profile_id: "dummy",
      snapshot_nama: "Tim Garuda",
      snapshot_nik: "7777777777777777",
      snapshot_jenkel: "Putra",
      snapshot_kontingen: "Kontingen A",
      status: "verified",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registration_entries).values({
      id: "en2b",
      registration_id: "r2b",
      discipline: "seni",
      seni_category_id: "s2",
      snapshot_category_name: "Seni Beregu",
      snapshot_age_category: "Dewasa",
      snapshot_jenkel: "Putra",
      fee_amount: 100000,
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registration_entry_members).values(
      ["8111111111111111", "8222222222222222", "8333333333333333"].map(
        (nik, index) => ({
          id: `m2b-${index}`,
          entry_id: "en2b",
          athlete_profile_id: "dummy",
          position: index + 1,
          snapshot_nama: `Anggota ${index + 1}`,
          snapshot_nik: nik,
        }),
      ),
    );

    await expect(
      buildExportPackage("e1", "u1", { db, now: new Date(NOW) }),
    ).rejects.toThrow(/Nama tim ganda/);
  });

  test("menolak tanggal event kosong", async () => {
    await db
      .update(events)
      .set({ event_date: null, event_end_date: null })
      .where(eq(events.id, "e1"));

    await expect(
      buildExportPackage("e1", "u1", { db, now: new Date(NOW) }),
    ).rejects.toThrow(/Tanggal mulai/);
  });
});
