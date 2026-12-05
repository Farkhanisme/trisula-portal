import { expect, test } from "bun:test";
import { formatTanggalID, formatWaktuID } from "../../lib/format/date";

test("formatTanggalID memformat tanggal ke bahasa Indonesia", () => {
  expect(formatTanggalID("2026-08-17")).toBe("17 Agustus 2026");
});

test("formatTanggalID memakai fallback untuk nilai kosong", () => {
  expect(formatTanggalID(null)).toBe("Tanggal menyusul");
  expect(formatTanggalID(undefined)).toBe("Tanggal menyusul");
  expect(formatTanggalID("", "Belum ada")).toBe("Belum ada");
});

test("formatTanggalID mengembalikan nilai asli bila tidak valid", () => {
  expect(formatTanggalID("bukan-tanggal")).toBe("bukan-tanggal");
});

test("formatWaktuID memformat waktu di zona Asia/Jakarta", () => {
  const hasil = formatWaktuID("2026-08-17T10:30:00.000Z");
  expect(hasil).toContain("Agustus");
  expect(hasil).toContain("17.30");
});

test("formatWaktuID memakai fallback untuk nilai kosong", () => {
  expect(formatWaktuID(null)).toBe("-");
  expect(formatWaktuID("", "—")).toBe("—");
});
