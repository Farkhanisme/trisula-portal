import { expect, test } from "bun:test";
import {
  ageOnEventDate,
  missingProfileFields,
} from "../../lib/registration/document-requirements";
import { isUnder18At } from "../../lib/registration/guardian-consent";
import { isValidPhone, normalizePhone } from "../../lib/validation/contact";

test("umur dihitung pada tanggal event", () => {
  expect(isUnder18At("2012-01-01", "2027-08-17")).toBe(true);
  expect(isUnder18At("2009-08-18", "2027-08-17")).toBe(true);
  expect(isUnder18At("2009-08-17", "2027-08-17")).toBe(false);
  expect(isUnder18At("2000-01-01", "2027-08-17")).toBe(false);
  expect(isUnder18At(null, "2027-08-17")).toBeNull();
});

test("ageOnEventDate mengembalikan umur atau null", () => {
  expect(ageOnEventDate("2012-01-01", "2027-08-17")).toBe(15);
  expect(ageOnEventDate(null, "2027-08-17")).toBeNull();
});

test("field profil yang belum lengkap", () => {
  expect(
    missingProfileFields({
      no_kk: null,
      alamat: "Jl. Contoh",
      tanggal_lahir: null,
    }),
  ).toEqual(["nomor KK", "tanggal lahir"]);
  expect(
    missingProfileFields({
      no_kk: "1234567890123456",
      alamat: "Jl. Contoh No. 1",
      tanggal_lahir: "2010-01-01",
    }),
  ).toEqual([]);
});

test("normalisasi dan validasi nomor HP/WhatsApp", () => {
  expect(normalizePhone("+62 812-3456-7890")).toBe("+6281234567890");
  expect(isValidPhone("081234567890")).toBe(true);
  expect(isValidPhone("+6281234567890")).toBe(true);
  expect(isValidPhone("12345")).toBe(false);
});
