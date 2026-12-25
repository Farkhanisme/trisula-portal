import { beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDb, type Db } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import {
  athlete_profiles,
  events,
  organizers,
  registrations,
  submissions,
  users,
} from "../../lib/db/schema";
import {
  AthleteDuplicateError,
  AthleteInUseError,
  AthleteNotFoundError,
  AthleteValidationError,
  assertAlamat,
  assertKelasSekolah,
  assertNik,
  assertNoKk,
  assertTanggalLahir,
  createAthlete,
  deleteAthlete,
  updateAthlete,
} from "../../lib/validation/athlete";

const NOW = "2026-12-04T00:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = createDb(":memory:");
  await migrate(db);

  await db.insert(users).values([
    {
      id: "u1",
      username: "atlet.satu",
      password_hash: "scrypt$contoh",
      display_name: "Atlet Satu",
      created_at: NOW,
      updated_at: NOW,
    },
    {
      id: "u2",
      username: "atlet.dua",
      password_hash: "scrypt$contoh",
      display_name: "Atlet Dua",
      created_at: NOW,
      updated_at: NOW,
    },
  ]);

  await db.insert(organizers).values({
    id: "o1",
    name: "Organizer",
    slug: "organizer",
    status: "approved",
    created_at: NOW,
    updated_at: NOW,
  });

  await db.insert(events).values({
    id: "e1",
    organizer_id: "o1",
    slug: "event-satu",
    name: "Event Satu",
    status: "published",
    created_at: NOW,
    updated_at: NOW,
  });
});

const base = {
  nama: "Budi Atlet",
  nik: "1234567890123456",
  noKk: "6543210987654321",
  jenkel: "Putra",
  ttl: "Bandung, 01-01-2010",
  tanggalLahir: "2010-01-01",
  alamat: "Jl. Contoh No. 1, Bandung",
  sekolah: "SMP 1",
};

describe("validasi dokumen atlet", () => {
  test("nomor KK harus 16 digit", () => {
    expect(() => assertNoKk("123")).toThrow(AthleteValidationError);
    expect(() => assertNoKk("12345678901234a")).toThrow(AthleteValidationError);
    expect(assertNoKk(" 6543210987654321 ")).toBe("6543210987654321");
  });

  test("alamat minimal 10 karakter", () => {
    expect(() => assertAlamat("Jl. A")).toThrow(AthleteValidationError);
    expect(assertAlamat("  Jl. Contoh No. 1, Bandung  ")).toBe(
      "Jl. Contoh No. 1, Bandung",
    );
  });

  test("tanggal lahir harus valid dan tidak di masa depan", () => {
    expect(() => assertTanggalLahir("01-01-2010")).toThrow(
      AthleteValidationError,
    );
    expect(() => assertTanggalLahir("2010-02-31")).toThrow(
      AthleteValidationError,
    );
    expect(assertTanggalLahir("2010-01-01")).toBe("2010-01-01");
    expect(() => assertTanggalLahir("2999-01-01")).toThrow(
      AthleteValidationError,
    );
  });
});

describe("profil atlet", () => {
  test("assertNik menolak 15 digit dan non-digit", () => {
    expect(() => assertNik("123456789012345")).toThrow(AthleteValidationError);
    expect(() => assertNik("123456789012345a")).toThrow(
      AthleteValidationError,
    );
    expect(assertNik(" 1234567890123456 ")).toBe("1234567890123456");
  });

  test("createAthlete menyimpan profil dan NIK sama di akun lain boleh", async () => {
    const first = await createAthlete({ userId: "u1", ...base, db });
    expect(first.nik).toBe("1234567890123456");

    const second = await createAthlete({
      userId: "u2",
      ...base,
      db,
    });
    expect(second.id).not.toBe(first.id);

    const rows = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.nik, base.nik));
    expect(rows).toHaveLength(2);
  });

  test("nomor KK opsional dan bisa dikosongkan", async () => {
    const tanpaKk = await createAthlete({
      userId: "u1",
      ...base,
      noKk: null,
      db,
    });
    expect(tanpaKk.no_kk).toBeNull();

    const denganKk = await createAthlete({
      userId: "u2",
      ...base,
      db,
    });
    expect(denganKk.no_kk).toBe(base.noKk);

    await updateAthlete(denganKk.id, "u2", { noKk: null }, db);
    const [row] = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.id, denganKk.id));
    expect(row.no_kk).toBeNull();
  });

  test("NIK sama pada akun yang sama ditolak", async () => {
    await createAthlete({ userId: "u1", ...base, db });

    await expect(
      createAthlete({ userId: "u1", ...base, nama: "Lain", db }),
    ).rejects.toThrow(AthleteDuplicateError);

    const rows = await db.select().from(athlete_profiles);
    expect(rows).toHaveLength(1);
  });

  test("updateAthlete hanya oleh pemilik", async () => {
    const created = await createAthlete({ userId: "u1", ...base, db });

    await expect(
      updateAthlete(created.id, "u2", { nama: "Bukan Pemilik" }, db),
    ).rejects.toThrow(AthleteNotFoundError);

    await updateAthlete(created.id, "u1", { nama: "Nama Baru" }, db);
    const [row] = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.id, created.id));
    expect(row.nama).toBe("Nama Baru");
  });

  test("deleteAthlete menolak profil yang sudah dipakai", async () => {
    const created = await createAthlete({ userId: "u1", ...base, db });

    await db.insert(submissions).values({
      id: "s1",
      event_id: "e1",
      user_id: "u1",
      status: "submitted",
      created_at: NOW,
      updated_at: NOW,
    });
    await db.insert(registrations).values({
      id: "r1",
      submission_id: "s1",
      event_id: "e1",
      athlete_profile_id: created.id,
      snapshot_nama: base.nama,
      snapshot_nik: base.nik,
      snapshot_jenkel: base.jenkel,
      status: "submitted",
      created_at: NOW,
      updated_at: NOW,
    });

    await expect(deleteAthlete(created.id, "u1", db)).rejects.toThrow(
      AthleteInUseError,
    );

    const rows = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.id, created.id));
    expect(rows).toHaveLength(1);
  });

  test("deleteAthlete menghapus profil yang belum dipakai", async () => {
    const created = await createAthlete({ userId: "u1", ...base, db });

    await deleteAthlete(created.id, "u1", db);

    const rows = await db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.id, created.id));
    expect(rows).toHaveLength(0);
  });
});
describe("kelas sekolah", () => {
  test("assertKelasSekolah menerima 1–6 dan menolak nilai lain", () => {
    expect(assertKelasSekolah(1)).toBe(1);
    expect(assertKelasSekolah("6")).toBe(6);
    expect(assertKelasSekolah("")).toBeNull();
    expect(() => assertKelasSekolah(0)).toThrow(AthleteValidationError);
    expect(() => assertKelasSekolah(7)).toThrow(AthleteValidationError);
    expect(() => assertKelasSekolah("abc")).toThrow(AthleteValidationError);
  });

  test("createAthlete dan updateAthlete menyimpan kelas sekolah", async () => {
    const created = await createAthlete({
      ...base,
      userId: "u1",
      kelasSekolah: 4,
      db,
    });
    expect(created.kelas_sekolah).toBe(4);

    const updated = await updateAthlete(
      created.id,
      "u1",
      { kelasSekolah: 5 },
      db,
    );
    expect(updated.kelas_sekolah).toBe(5);
  });
});
