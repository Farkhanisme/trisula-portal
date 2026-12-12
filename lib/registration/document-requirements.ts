import { isUnder18At } from "./guardian-consent";
import {
  RegistrationValidationError,
  type AthleteSelection,
  type LoadedConfig,
} from "./submit";

export type AthleteDocumentProfile = {
  id: string;
  nama: string;
  no_kk: string | null;
  alamat: string | null;
  tanggal_lahir: string | null;
};

export function participantIds(athletes: AthleteSelection[]): string[] {
  const ids = new Set<string>();

  for (const selection of athletes) {
    ids.add(selection.athleteId);
    for (const entry of selection.entries) {
      if (entry.discipline === "seni") {
        for (const participantId of entry.participantIds) {
          ids.add(participantId);
        }
      }
    }
  }

  return [...ids];
}

export function missingProfileFields(
  profile: Pick<AthleteDocumentProfile, "no_kk" | "alamat" | "tanggal_lahir">,
): string[] {
  const missing: string[] = [];
  if (!profile.no_kk) missing.push("nomor KK");
  if (!profile.alamat) missing.push("alamat");
  if (!profile.tanggal_lahir) missing.push("tanggal lahir");
  return missing;
}

export function isProfileComplete(
  profile: Pick<AthleteDocumentProfile, "no_kk" | "alamat" | "tanggal_lahir">,
): boolean {
  return missingProfileFields(profile).length === 0;
}

export function assertParticipantProfiles(
  config: LoadedConfig,
  athletes: AthleteSelection[],
): void {
  const errors: Array<{ code: string; message: string }> = [];

  for (const id of participantIds(athletes)) {
    const profile = config.athleteById.get(id);
    if (!profile) {
      errors.push({
        code: "ATLET_TIDAK_DITEMUKAN",
        message: "Atlet tidak ditemukan",
      });
      continue;
    }

    const missing = missingProfileFields(profile);
    if (missing.length > 0) {
      errors.push({
        code: "DOKUMEN_ATLET_BELUM_LENGKAP",
        message: `Lengkapi ${missing.join(", ")} untuk ${profile.nama}`,
      });
    }
  }

  if (errors.length > 0) {
    throw new RegistrationValidationError(errors);
  }
}

export function minorParticipantIds(
  config: LoadedConfig,
  athletes: AthleteSelection[],
): string[] {
  const eventDate = config.event.event_date;

  return participantIds(athletes).filter((id) => {
    const profile = config.athleteById.get(id);
    if (!profile) return false;
    return isUnder18At(profile.tanggal_lahir, eventDate) === true;
  });
}

export function ageOnEventDate(
  tanggalLahir: string | null,
  eventDate: string | null | undefined,
): number | null {
  if (!tanggalLahir) return null;
  const birth = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggalLahir);
  if (!birth) return null;

  const reference = eventDate ?? new Date().toISOString().slice(0, 10);
  const ref = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reference);
  if (!ref) return null;

  let age = Number(ref[1]) - Number(birth[1]);
  if (
    Number(ref[2]) < Number(birth[2]) ||
    (Number(ref[2]) === Number(birth[2]) &&
      Number(ref[3]) < Number(birth[3]))
  ) {
    age -= 1;
  }

  return age >= 0 ? age : null;
}
