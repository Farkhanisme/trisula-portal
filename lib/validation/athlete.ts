import { and, eq } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  athlete_profiles,
  registration_entry_members,
  registrations,
  submission_athlete_consents,
} from "../db/schema";

export class AthleteValidationError extends Error {
  constructor(message = "Data atlet tidak valid") {
    super(message);
    this.name = "AthleteValidationError";
  }
}

export class AthleteDuplicateError extends Error {
  constructor(message = "NIK sudah terdaftar pada akun ini") {
    super(message);
    this.name = "AthleteDuplicateError";
  }
}

export class AthleteInUseError extends Error {
  constructor(message = "Profil atlet sudah dipakai pada pendaftaran") {
    super(message);
    this.name = "AthleteInUseError";
  }
}

export class AthleteNotFoundError extends Error {
  constructor(message = "Profil atlet tidak ditemukan") {
    super(message);
    this.name = "AthleteNotFoundError";
  }
}

/**
 * Validate and normalize a NIK: exactly 16 digits (Spec §5.6).
 */
export function assertNik(value: string): string {
  const nik = value.trim();
  if (!/^\d{16}$/.test(nik)) {
    throw new AthleteValidationError("NIK harus 16 digit angka");
  }
  return nik;
}

export function assertNoKk(value: string): string {
  const noKk = value.trim();
  if (!/^\d{16}$/.test(noKk)) {
    throw new AthleteValidationError("Nomor KK harus 16 digit angka");
  }
  return noKk;
}

export function assertAlamat(value: string): string {
  const alamat = value.trim();
  if (alamat.length < 10) {
    throw new AthleteValidationError("Alamat minimal 10 karakter");
  }
  if (alamat.length > 500) {
    throw new AthleteValidationError("Alamat maksimal 500 karakter");
  }
  return alamat;
}

export function assertKelasSekolah(
  value: number | string | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) {
    throw new AthleteValidationError(
      "Kelas sekolah harus bilangan bulat 1–6 (relatif terhadap jenjang)",
    );
  }
  return parsed;
}

export function assertTanggalLahir(value: string): string {
  const tanggal = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  if (!match) {
    throw new AthleteValidationError("Tanggal lahir tidak valid");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day ||
    parsed.getTime() > Date.now()
  ) {
    throw new AthleteValidationError("Tanggal lahir tidak valid");
  }

  return tanggal;
}

function isNikConflict(error: unknown): boolean {
  let current: unknown = error;

  while (current instanceof Error) {
    if (
      current.message.includes("UNIQUE constraint failed") &&
      current.message.includes("athlete_profiles")
    ) {
      return true;
    }
    current = (current as { cause?: unknown }).cause;
  }

  return false;
}

async function ownedProfile(id: string, userId: string, db: Db) {
  const [row] = await db
    .select()
    .from(athlete_profiles)
    .where(
      and(eq(athlete_profiles.id, id), eq(athlete_profiles.user_id, userId)),
    )
    .limit(1);

  if (!row) {
    throw new AthleteNotFoundError();
  }

  return row;
}

export type CreateAthleteInput = {
  userId: string;
  nama: string;
  nik: string;
  noKk?: string | null;
  jenkel: string;
  ttl: string;
  tanggalLahir: string;
  alamat: string;
  sekolah?: string | null;
  kelasSekolah?: number | null;
  db?: Db;
};

export async function createAthlete(input: CreateAthleteInput) {
  const db = input.db ?? getDb();
  const nama = input.nama.trim();
  const jenkel = input.jenkel.trim();
  const ttl = input.ttl.trim();
  const nik = assertNik(input.nik);
  const noKk =
    input.noKk && input.noKk.trim() ? assertNoKk(input.noKk) : null;
  const alamat = assertAlamat(input.alamat);
  const tanggalLahir = assertTanggalLahir(input.tanggalLahir);

  if (!nama || !jenkel || !ttl) {
    throw new AthleteValidationError("Nama, jenkel, dan TTL wajib diisi");
  }

  const now = new Date().toISOString();

  try {
    const [row] = await db
      .insert(athlete_profiles)
      .values({
        id: ulid(),
        user_id: input.userId,
        nik,
        no_kk: noKk,
        nama,
        jenkel,
        ttl,
        tanggal_lahir: tanggalLahir,
        alamat,
        sekolah: input.sekolah?.trim() || null,
        kelas_sekolah: assertKelasSekolah(input.kelasSekolah),
        created_at: now,
        updated_at: now,
      })
      .returning();

    return row;
  } catch (error) {
    if (isNikConflict(error)) {
      throw new AthleteDuplicateError();
    }
    throw error;
  }
}

export type UpdateAthleteInput = {
  nama?: string;
  nik?: string;
  noKk?: string | null;
  jenkel?: string;
  ttl?: string;
  tanggalLahir?: string;
  alamat?: string;
  sekolah?: string | null;
  kelasSekolah?: number | null;
};

export async function updateAthlete(
  id: string,
  userId: string,
  input: UpdateAthleteInput,
  db: Db = getDb(),
) {
  const current = await ownedProfile(id, userId, db);

  const patch: Record<string, unknown> = {};
  if (input.nama !== undefined) {
    const nama = input.nama.trim();
    if (!nama) throw new AthleteValidationError("Nama wajib diisi");
    patch.nama = nama;
  }
  if (input.nik !== undefined) {
    patch.nik = assertNik(input.nik);
  }
  if (input.noKk !== undefined) {
    patch.no_kk =
      input.noKk && input.noKk.trim() ? assertNoKk(input.noKk) : null;
  }
  if (input.jenkel !== undefined) {
    patch.jenkel = input.jenkel.trim();
  }
  if (input.ttl !== undefined) {
    patch.ttl = input.ttl.trim();
  }
  if (input.tanggalLahir !== undefined) {
    patch.tanggal_lahir = assertTanggalLahir(input.tanggalLahir);
  }
  if (input.alamat !== undefined) {
    patch.alamat = assertAlamat(input.alamat);
  }
  if (input.sekolah !== undefined) {
    patch.sekolah = input.sekolah?.trim() || null;
  }
  if (input.kelasSekolah !== undefined) {
    patch.kelas_sekolah = assertKelasSekolah(input.kelasSekolah);
  }

  if (Object.keys(patch).length === 0) {
    return current;
  }

  patch.updated_at = new Date().toISOString();

  try {
    const [row] = await db
      .update(athlete_profiles)
      .set(patch)
      .where(eq(athlete_profiles.id, id))
      .returning();
    return row;
  } catch (error) {
    if (isNikConflict(error)) {
      throw new AthleteDuplicateError();
    }
    throw error;
  }
}

export async function deleteAthlete(
  id: string,
  userId: string,
  db: Db = getDb(),
): Promise<void> {
  await ownedProfile(id, userId, db);

  const [usedInRegistration] = await db
    .select({ id: registrations.id })
    .from(registrations)
    .where(eq(registrations.athlete_profile_id, id))
    .limit(1);

  const [usedInTeam] = await db
    .select({ id: registration_entry_members.id })
    .from(registration_entry_members)
    .where(eq(registration_entry_members.athlete_profile_id, id))
    .limit(1);

  const [usedInConsent] = await db
    .select({ id: submission_athlete_consents.id })
    .from(submission_athlete_consents)
    .where(eq(submission_athlete_consents.athlete_profile_id, id))
    .limit(1);

  if (usedInRegistration || usedInTeam || usedInConsent) {
    throw new AthleteInUseError();
  }

  await db.delete(athlete_profiles).where(eq(athlete_profiles.id, id));
}