import type { SeniRow, TandingRow } from "./xlsx";

export type ExportValidationIssue = {
  sheet: "event" | "config" | "atlet_tanding" | "atlet_seni";
  row: number | null;
  nik: string;
  pesan: string;
};

export class ExportValidationError extends Error {
  errors: ExportValidationIssue[];

  constructor(errors: ExportValidationIssue[]) {
    const first = errors[0];
    super(
      first
        ? `${first.sheet}${first.row ? ` baris ${first.row}` : ""}: ${first.pesan}`
        : "Paket ekspor tidak valid.",
    );
    this.name = "ExportValidationError";
    this.errors = errors;
  }
}

export const KELAS_SEKOLAH_RANGES: Record<string, [number, number]> = {
  "usia dini": [1, 6],
  "pra remaja": [1, 3],
  remaja: [1, 3],
};

const SENI_TEAM_SIZE: Record<string, number> = {
  TUNGGAL: 1,
  BEREGU: 3,
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const normalizeName = (value: unknown) =>
  String(value ?? "").trim().replace(/\s+/g, " ");

const nameKey = (value: unknown) => normalizeName(value).toLowerCase();

const isValidIsoDate = (value: string) => {
  if (!ISO_DATE.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed);
};

export const isNikValid = (value: string) => /^\d{16}$/.test(value);

export type ValidateExportInput = {
  event: {
    name: string | null;
    event_date: string | null;
    event_end_date: string | null;
  };
  tandingRows: TandingRow[];
  seniRows: SeniRow[];
  seniMode: string;
};

export function validateExportRows(input: ValidateExportInput): ExportValidationIssue[] {
  const errors: ExportValidationIssue[] = [];
  const push = (
    sheet: ExportValidationIssue["sheet"],
    row: number | null,
    nik: string,
    pesan: string,
  ) => {
    errors.push({ sheet, row, nik, pesan });
  };

  if (!normalizeName(input.event.name)) {
    push("event", null, "", "Nama event wajib diisi.");
  }
  const start = normalizeName(input.event.event_date);
  const end = normalizeName(input.event.event_end_date) || start;
  if (!isValidIsoDate(start)) {
    push("event", null, "", "Tanggal mulai event wajib berformat YYYY-MM-DD.");
  }
  if (!isValidIsoDate(end)) {
    push("event", null, "", "Tanggal selesai event wajib berformat YYYY-MM-DD.");
  }

  const tandingSeenNik = new Set<string>();
  input.tandingRows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (!normalizeName(row.kontingen)) {
      push("atlet_tanding", rowNumber, row.nik, "Kontingen wajib diisi.");
    }
    const nik = normalizeName(row.nik);
    if (!isNikValid(nik)) {
      push("atlet_tanding", rowNumber, nik, "NIK harus 16 digit angka.");
    }
    if (tandingSeenNik.has(nik)) {
      push("atlet_tanding", rowNumber, nik, "NIK ganda dalam file tanding.");
    } else {
      tandingSeenNik.add(nik);
    }

    const range = KELAS_SEKOLAH_RANGES[nameKey(row.k_usia)];
    const grade = row.kelas_sekolah;
    if (range) {
      const [min, max] = range;
      if (
        grade === null ||
        grade === undefined ||
        !Number.isInteger(grade) ||
        grade < min ||
        grade > max
      ) {
        push(
          "atlet_tanding",
          rowNumber,
          nik,
          `Kelas sekolah untuk ${normalizeName(row.k_usia)} wajib bilangan bulat ${min}–${max}.`,
        );
      }
    } else if (grade !== null && grade !== undefined) {
      push(
        "atlet_tanding",
        rowNumber,
        nik,
        "Kelas sekolah hanya untuk kategori Usia Dini, Pra Remaja, atau Remaja.",
      );
    }
  });

  const seniMode = input.seniMode === "multiple" ? "multiple" : "single";
  const seenNikSingle = new Set<string>();
  const seenNikKategori = new Set<string>();
  const seenTeamKeys = new Set<string>();
  const checkDuplicateNik = (
    rowNumber: number,
    nik: string,
    kategori: string,
  ) => {
    if (seniMode === "single") {
      if (seenNikSingle.has(nik)) {
        push("atlet_seni", rowNumber, nik, "NIK ganda dalam file seni (mode single).");
      } else {
        seenNikSingle.add(nik);
      }
      return;
    }
    const key = `${nik}|${kategori}`;
    if (seenNikKategori.has(key)) {
      push(
        "atlet_seni",
        rowNumber,
        nik,
        `NIK ganda untuk kategori seni ${kategori} (mode multiple).`,
      );
    } else {
      seenNikKategori.add(key);
    }
  };

  input.seniRows.forEach((row, index) => {
    const rowNumber = index + 2;
    if (!normalizeName(row.kontingen)) {
      push("atlet_seni", rowNumber, row.nik, "Kontingen wajib diisi.");
    }
    const kategori = normalizeName(row.kategori_seni).toUpperCase();
    if (!(kategori in SENI_TEAM_SIZE)) {
      push(
        "atlet_seni",
        rowNumber,
        row.nik,
        "Kategori seni hanya TUNGGAL atau BEREGU.",
      );
      return;
    }
    const teamSize = SENI_TEAM_SIZE[kategori];
    const nik = normalizeName(row.nik);
    const namaTim = normalizeName(row.nama_tim);
    const memberCount = row.members.length;

    if (teamSize === 1) {
      if (!isNikValid(nik)) {
        push("atlet_seni", rowNumber, nik, "NIK atlet TUNGGAL harus 16 digit angka.");
      } else {
        checkDuplicateNik(rowNumber, nik, kategori);
      }
      if (namaTim) {
        push("atlet_seni", rowNumber, nik, "Baris TUNGGAL tidak boleh memiliki nama_tim.");
      }
      if (memberCount > 0) {
        push("atlet_seni", rowNumber, nik, "Baris TUNGGAL tidak boleh memiliki anggota tim.");
      }
      return;
    }

    if (nik) {
      push("atlet_seni", rowNumber, nik, "Baris tim harus memiliki NIK kosong.");
    }
    if (!namaTim) {
      push("atlet_seni", rowNumber, "", "Nama tim wajib diisi untuk BEREGU.");
    } else if (normalizeName(row.nama_atlet) !== namaTim) {
      push("atlet_seni", rowNumber, "", "nama_atlet harus sama dengan nama_tim.");
    }
    if (row.nama_atlet !== undefined) {
      const teamKey = [
        nameKey(row.nama_atlet),
        nameKey(row.jenkel),
        nameKey(row.k_usia),
        kategori,
      ].join("|");
      if (seenTeamKeys.has(teamKey)) {
        push(
          "atlet_seni",
          rowNumber,
          "",
          "Nama tim ganda dalam kategori yang sama.",
        );
      } else {
        seenTeamKeys.add(teamKey);
      }
    }
    if (memberCount !== teamSize) {
      push(
        "atlet_seni",
        rowNumber,
        "",
        `${kategori} wajib memiliki ${teamSize} anggota.`,
      );
    }
    row.members.forEach((member, memberIndex) => {
      const memberNik = normalizeName(member.nik);
      if (!normalizeName(member.nama)) {
        push(
          "atlet_seni",
          rowNumber,
          memberNik,
          `Nama anggota ${memberIndex + 1} wajib diisi.`,
        );
      }
      if (!isNikValid(memberNik)) {
        push(
          "atlet_seni",
          rowNumber,
          memberNik,
          `NIK anggota ${memberIndex + 1} harus 16 digit angka.`,
        );
      } else {
        checkDuplicateNik(rowNumber, memberNik, kategori);
      }
    });
  });

  return errors;
}

export function assertValidExportRows(input: ValidateExportInput): void {
  const errors = validateExportRows(input);
  if (errors.length > 0) throw new ExportValidationError(errors);
}
