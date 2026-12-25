"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "../lib/auth/guards";
import {
  AthleteDuplicateError,
  AthleteInUseError,
  AthleteNotFoundError,
  AthleteValidationError,
  createAthlete,
  deleteAthlete,
  updateAthlete,
} from "../lib/validation/athlete";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

function mapError(error: unknown, path: string): never {
  if (error instanceof AthleteValidationError) fail(path, "validasi");
  if (error instanceof AthleteDuplicateError) fail(path, "duplikat");
  if (error instanceof AthleteInUseError) fail(path, "dipakai");
  if (error instanceof AthleteNotFoundError) fail(path, "tidak_ditemukan");
  fail(path, "gagal");
}

function optionalKelasSekolah(formData: FormData): number | null {
  const raw = field(formData, "kelas_sekolah");
  if (!raw) return null;
  return Number(raw);
}

export async function createAthleteAction(formData: FormData): Promise<void> {
  const auth = await requireUser("/akun/atlet/baru");

  try {
    await createAthlete({
      userId: auth.user.id,
      nama: field(formData, "nama"),
      nik: field(formData, "nik"),
      noKk: field(formData, "no_kk") || null,
      jenkel: field(formData, "jenkel"),
      ttl: field(formData, "ttl"),
      tanggalLahir: field(formData, "tanggal_lahir"),
      alamat: field(formData, "alamat"),
      sekolah: field(formData, "sekolah") || null,
      kelasSekolah: optionalKelasSekolah(formData),
    });
  } catch (error) {
    mapError(error, "/akun/atlet/baru");
  }

  revalidatePath("/akun/atlet");
  redirect("/akun/atlet?created=1");
}

export async function updateAthleteAction(formData: FormData): Promise<void> {
  const id = field(formData, "athlete_id");
  const auth = await requireUser(`/akun/atlet/${id}`);
  const path = `/akun/atlet/${id}`;

  if (!id) {
    redirect("/akun/atlet");
  }

  try {
    await updateAthlete(
      id,
      auth.user.id,
      {
        nama: field(formData, "nama"),
        nik: field(formData, "nik"),
        noKk: field(formData, "no_kk") || null,
        jenkel: field(formData, "jenkel"),
        ttl: field(formData, "ttl"),
        tanggalLahir: field(formData, "tanggal_lahir"),
        alamat: field(formData, "alamat"),
        sekolah: field(formData, "sekolah") || null,
        kelasSekolah: optionalKelasSekolah(formData),
      },
    );
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath("/akun/atlet");
  redirect(`${path}?updated=1`);
}

export async function deleteAthleteAction(formData: FormData): Promise<void> {
  const id = field(formData, "athlete_id");
  const auth = await requireUser("/akun/atlet");

  if (!id) {
    redirect("/akun/atlet");
  }

  try {
    await deleteAthlete(id, auth.user.id);
  } catch (error) {
    mapError(error, "/akun/atlet");
  }

  revalidatePath("/akun/atlet");
  redirect("/akun/atlet?deleted=1");
}