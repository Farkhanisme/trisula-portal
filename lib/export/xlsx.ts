import ExcelJS from "exceljs";

export type TandingRow = {
  nama_atlet: string;
  jenkel: string;
  k_usia: string;
  kelas: string;
  kontingen: string;
  sekolah: string;
  nik: string;
  ttl: string;
  pelatih: string;
  no_pelatih: string;
  kelas_sekolah: number | null;
};

export type SeniRow = {
  nama_atlet: string;
  jenkel: string;
  k_usia: string;
  kontingen: string;
  sekolah: string;
  nik: string;
  ttl: string;
  pelatih: string;
  no_pelatih: string;
  kategori_seni: string;
  nama_tim: string;
  members: Array<{ nama: string; nik: string }>;
};

const TANDING_HEADERS = [
  "nama_atlet",
  "jenkel",
  "k_usia",
  "kelas",
  "kontingen",
  "sekolah",
  "nik",
  "ttl",
  "pelatih",
  "no_pelatih",
  "kelas_sekolah",
];

const SENI_HEADERS = [
  "nama_atlet",
  "jenkel",
  "k_usia",
  "kontingen",
  "sekolah",
  "nik",
  "ttl",
  "pelatih",
  "no_pelatih",
  "kategori_seni",
  "nama_tim",
  "anggota_1_nama",
  "anggota_1_nik",
  "anggota_2_nama",
  "anggota_2_nik",
  "anggota_3_nama",
  "anggota_3_nik",
  "anggota_4_nama",
  "anggota_4_nik",
  "anggota_5_nama",
  "anggota_5_nik",
  "anggota_6_nama",
  "anggota_6_nik",
];

async function writeSheet(
  headers: string[],
  rows: Array<Array<string | number>>,
) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Atlet");
  sheet.addRow(headers);
  sheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    const added = sheet.addRow(row);
    // Keep NIK / phone-like columns as text.
    headers.forEach((header, index) => {
      if (
        header === "nik" ||
        header.endsWith("_nik") ||
        header === "no_pelatih"
      ) {
        added.getCell(index + 1).numFmt = "@";
      }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

export async function buildTandingXlsx(rows: TandingRow[]): Promise<Uint8Array> {
  return writeSheet(
    TANDING_HEADERS,
    rows.map((row) => [
      row.nama_atlet,
      row.jenkel,
      row.k_usia,
      row.kelas,
      row.kontingen,
      row.sekolah,
      row.nik,
      row.ttl,
      row.pelatih,
      row.no_pelatih,
      row.kelas_sekolah ?? "",
    ]),
  );
}

export async function buildSeniXlsx(rows: SeniRow[]): Promise<Uint8Array> {
  return writeSheet(
    SENI_HEADERS,
    rows.map((row) => {
      const members = [...row.members];
      while (members.length < 6) {
        members.push({ nama: "", nik: "" });
      }

      return [
        row.nama_atlet,
        row.jenkel,
        row.k_usia,
        row.kontingen,
        row.sekolah,
        row.nik,
        row.ttl,
        row.pelatih,
        row.no_pelatih,
        row.kategori_seni,
        row.nama_tim,
        ...members.slice(0, 6).flatMap((member) => [member.nama, member.nik]),
      ];
    }),
  );
}
