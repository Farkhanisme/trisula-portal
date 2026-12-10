import type { RegistrationScope } from "./scope";

export type EligibilityError = {
  code: string;
  message: string;
  entryIndex?: number;
};
export type EligibilityResult = {
  ok: boolean;
  errors: EligibilityError[];
};

export type AthleteRef = {
  id: string;
  jenkel: string;
};

export type ClassRef = {
  id: string;
  jenkel: string;
  isActive: boolean;
};

export type SeniCategoryRef = {
  id: string;
  jenkel: string;
  isActive: boolean;
  teamSize: number;
};

export type TandingProposal = {
  discipline: "tanding";
  athleteId: string;
  classId: string;
};

export type SeniProposal = {
  discipline: "seni";
  athleteId: string;
  seniCategoryId: string;
  participantIds: string[];
};

export type ProposalEntry = TandingProposal | SeniProposal;

export type EligibilityInput = {
  event: { id: string };
  seniMode: "single" | "multiple";
  registrationScope: RegistrationScope;
  entries: ProposalEntry[];
  athletes: AthleteRef[];
  classes: ClassRef[];
  seniCategories: SeniCategoryRef[];
  /** Optional pre-computed NIK claim conflicts; each becomes an error. */
  claims?: Array<{ athleteId: string; scopeKey: string; message?: string }>;
};

function error(
  code: string,
  message: string,
  entryIndex?: number,
): EligibilityError {
  return entryIndex === undefined
    ? { code, message }
    : { code, message, entryIndex };
}

/**
 * Pure evaluation of a proposed selection (Spec §5.7). No database access:
 * callers pass the event's active classes/categories and the account's
 * athletes, so the rules can be unit tested and reused by the wizard preview.
 */
export function evaluateSelection(input: EligibilityInput): EligibilityResult {
  const errors: EligibilityError[] = [];

  for (const claim of input.claims ?? []) {
    errors.push(
      error(
        "KLAIM_NIK_TERPAKAI",
        claim.message ?? `NIK atlet ${claim.athleteId} sudah diklaim di event ini`,
      ),
    );
  }

  const athleteById = new Map(input.athletes.map((a) => [a.id, a]));
  const classById = new Map(input.classes.map((c) => [c.id, c]));
  const seniById = new Map(input.seniCategories.map((s) => [s.id, s]));

  const tandingCount = new Map<string, number>();
  const seniCount = new Map<string, number>();
  const seniByCategory = new Map<string, number>();
  const entryCount = new Map<string, number>();

  input.entries.forEach((entry, index) => {
    if (entry.discipline === "tanding") {
      const athlete = athleteById.get(entry.athleteId);
      if (!athlete) {
        errors.push(
          error(
            "ATLET_TIDAK_DITEMUKAN",
            "Atlet tidak ditemukan pada akun ini",
            index,
          ),
        );
        return;
      }

      const sportClass = classById.get(entry.classId);
      if (!sportClass) {
        errors.push(
          error("KELAS_TIDAK_DITEMUKAN", "Kelas tanding tidak ditemukan", index),
        );
        return;
      }
      if (!sportClass.isActive) {
        errors.push(error("KELAS_NONAKTIF", "Kelas tanding nonaktif", index));
      }
      if (sportClass.jenkel !== athlete.jenkel) {
        errors.push(
          error(
            "JENKEL_TIDAK_COCOK",
            "Jenis kelamin atlet tidak cocok dengan kelas",
            index,
          ),
        );
      }

      tandingCount.set(
        entry.athleteId,
        (tandingCount.get(entry.athleteId) ?? 0) + 1,
      );
      entryCount.set(
        entry.athleteId,
        (entryCount.get(entry.athleteId) ?? 0) + 1,
      );
      return;
    }

    const category = seniById.get(entry.seniCategoryId);
    if (!category) {
      errors.push(
        error(
          "KATEGORI_TIDAK_DITEMUKAN",
          "Kategori seni tidak ditemukan",
          index,
        ),
      );
      return;
    }
    if (!category.isActive) {
      errors.push(error("KATEGORI_NONAKTIF", "Kategori seni nonaktif", index));
    }

    const participants = entry.participantIds;
    if (new Set(participants).size !== participants.length) {
      errors.push(
        error("ANGGOTA_DUPLIKAT", "Anggota tim tidak boleh duplikat", index),
      );
    }
    if (participants.length !== category.teamSize) {
      errors.push(
        error(
          "UKURAN_TIM",
          `Tim harus berisi ${category.teamSize} atlet`,
          index,
        ),
      );
    }

    for (const participantId of participants) {
      const participant = athleteById.get(participantId);
      if (!participant) {
        errors.push(
          error(
            "ATLET_TIDAK_DITEMUKAN",
            "Anggota tim bukan milik akun ini",
            index,
          ),
        );
        continue;
      }
      if (participant.jenkel !== category.jenkel) {
        errors.push(
          error(
            "JENKEL_TIDAK_COCOK",
            "Jenis kelamin anggota tidak cocok dengan kategori seni",
            index,
          ),
        );
      }

      seniCount.set(participantId, (seniCount.get(participantId) ?? 0) + 1);
      entryCount.set(
        participantId,
        (entryCount.get(participantId) ?? 0) + 1,
      );

      if (input.seniMode === "multiple") {
        const key = `${participantId}:${category.id}`;
        seniByCategory.set(key, (seniByCategory.get(key) ?? 0) + 1);
      }
    }
  });

  if (input.registrationScope === "single_entry") {
    for (const [, total] of entryCount) {
      if (total > 1) {
        errors.push(
          error(
            "SATU_ENTRI_SAJA",
            "Atlet hanya boleh terdaftar di satu kategori pada event ini",
          ),
        );
      }
    }
  }

  for (const [athleteId, total] of tandingCount) {
    if (total > 1) {
      errors.push(
        error(
          "TANDING_GANDA",
          `Atlet ${athleteId} memilih lebih dari satu kelas tanding`,
        ),
      );
    }
  }

  if (input.seniMode === "single") {
    for (const [athleteId, total] of seniCount) {
      if (total > 1) {
        errors.push(
          error(
            "SENI_SINGLE_LIMIT",
            `Atlet ${athleteId} hanya boleh mengikuti satu kategori seni`,
          ),
        );
      }
    }
  } else {
    for (const [key, total] of seniByCategory) {
      if (total > 1) {
        const [athleteId] = key.split(":");
        errors.push(
          error(
            "SENI_DUPLIKAT",
            `Atlet ${athleteId} terdaftar dua kali pada kategori seni yang sama`,
          ),
        );
      }
    }
  }

  return { ok: errors.length === 0, errors };
}