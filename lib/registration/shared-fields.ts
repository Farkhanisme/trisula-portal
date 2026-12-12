export type StoredSharedFields = {
  kontingen: string | null;
  pelatih: string | null;
  noPelatih: string | null;
};

type SharedFieldSource = {
  kontingen: string | null;
  pelatih: string | null;
  noPelatih: string | null;
};

const EMPTY_SHARED: StoredSharedFields = {
  kontingen: null,
  pelatih: null,
  noPelatih: null,
};

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function cleanTuple(source: SharedFieldSource): StoredSharedFields {
  return {
    kontingen: clean(source.kontingen),
    pelatih: clean(source.pelatih),
    noPelatih: clean(source.noPelatih),
  };
}

function signature(fields: StoredSharedFields): string {
  return JSON.stringify([
    fields.kontingen,
    fields.pelatih,
    fields.noPelatih,
  ]);
}

/**
 * Resolve data kontingen/pelatih untuk pengajuan baru maupun lama.
 *
 * Data lama tidak punya kolom shared di submission. Untuk itu dipakai satu
 * tuple utuh dari snapshot registrasi pertama, bukan mencampur field dari
 * atlet yang berbeda.
 */
export function resolveStoredSharedFields(
  submission: SharedFieldSource,
  registrations: SharedFieldSource[],
): { fields: StoredSharedFields; hasLegacyConflict: boolean } {
  const stored = cleanTuple(submission);
  const candidates = registrations
    .map(cleanTuple)
    .filter(
      (fields) =>
        fields.kontingen !== null ||
        fields.pelatih !== null ||
        fields.noPelatih !== null,
    );
  const source = candidates[0] ?? EMPTY_SHARED;
  const submissionEmpty =
    stored.kontingen === null &&
    stored.pelatih === null &&
    stored.noPelatih === null;
  const hasLegacyConflict =
    submissionEmpty &&
    new Set(candidates.map(signature)).size > 1;

  return {
    fields: {
      kontingen: stored.kontingen ?? source.kontingen,
      pelatih: stored.pelatih ?? source.pelatih,
      noPelatih: stored.noPelatih ?? source.noPelatih,
    },
    hasLegacyConflict,
  };
}
