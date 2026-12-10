import { describe, expect, test } from "bun:test";
import { formatClassWeight } from "../../lib/format/weight";
import { parseTandingClassText } from "../../lib/validation/tanding-class-import";

const SAMPLE = `NO ATLET
NOMOR LOMBA /
TANDING
ATLET NOMOR LOMBA /
TANDING
1 Putra Seni Tunggal Putri Seni Tunggal
Under Kelas A (24-26 Kg) Under Kelas A (24-26 Kg)
Kelas A (26 – 28 Kg) A (26 – 28 Kg)
Kelas B ( 28 – 30 KG ) B (28 – 30 Kg)`;

describe("parseTandingClassText", () => {
  test("menggabungkan kolom ganda dan memilih label terpanjang", () => {
    const rows = parseTandingClassText(SAMPLE);

    expect(rows.map((row) => row.name)).toEqual([
      "Under Kelas A",
      "Kelas A",
      "Kelas B",
    ]);
    expect(rows.map((row) => [row.weightMin, row.weightMax])).toEqual([
      [24, 26],
      [26, 28],
      [28, 30],
    ]);
    expect(rows.every((row) => row.occurrences === 2)).toBe(true);
  });

  test("menandai kelas yang hanya muncul sekali", () => {
    const rows = parseTandingClassText("Kelas F (70 – 75 Kg)");

    expect(rows).toHaveLength(1);
    expect(rows[0].occurrences).toBe(1);
  });

  test("menandai rentang tidak valid", () => {
    const rows = parseTandingClassText("Kelas Z (80 – 70 Kg)");

    expect(rows[0].problem).toBe(
      "Berat minimum harus lebih kecil dari maksimum",
    );
  });

  test("mengabaikan baris tanpa pola kelas", () => {
    expect(parseTandingClassText("Kelas A\nSeni Tunggal\nNO ATLET")).toEqual([]);
  });

  test("menerima label tanpa awalan Kelas", () => {
    const rows = parseTandingClassText("C (32 – 34 Kg)");

    expect(rows[0].name).toBe("C");
  });
});

describe("formatClassWeight", () => {
  test("menggabungkan rentang", () => {
    expect(formatClassWeight(24, 26)).toBe("24–26 Kg");
    expect(formatClassWeight(null, 26)).toBeNull();
    expect(formatClassWeight(24, null)).toBeNull();
    expect(formatClassWeight(undefined, undefined)).toBeNull();
  });
});
