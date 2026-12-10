import { describe, expect, test } from "bun:test";
import {
  evaluateSelection,
  type EligibilityInput,
} from "../../lib/registration/eligibility";

const athletes = [
  { id: "a1", jenkel: "Putra" },
  { id: "a2", jenkel: "Putra" },
  { id: "a3", jenkel: "Putri" },
];

const classes = [
  { id: "c1", jenkel: "Putra", isActive: true },
  { id: "c2", jenkel: "Putra", isActive: true },
  { id: "c3", jenkel: "Putri", isActive: true },
  { id: "c-off", jenkel: "Putra", isActive: false },
];

const seniCategories = [
  { id: "s1", jenkel: "Putra", isActive: true, teamSize: 1 },
  { id: "s2", jenkel: "Putra", isActive: true, teamSize: 2 },
  { id: "s3", jenkel: "Putra", isActive: true, teamSize: 3 },
];

function evaluate(
  overrides: Partial<EligibilityInput> & { entries: EligibilityInput["entries"] },
) {
  return evaluateSelection({
    event: { id: "e1" },
    seniMode: "single",
    registrationScope: "open",
    athletes,
    classes,
    seniCategories,
    ...overrides,
  });
}

function codes(result: ReturnType<typeof evaluate>) {
  return result.errors.map((error) => error.code);
}

describe("kelayakan pendaftaran", () => {
  test("tanding dua kelas untuk atlet sama ditolak", () => {
    const result = evaluate({
      entries: [
        { discipline: "tanding", athleteId: "a1", classId: "c1" },
        { discipline: "tanding", athleteId: "a1", classId: "c2" },
      ],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("TANDING_GANDA");
  });

  test("seni single menolak tunggal + beregu", () => {
    const result = evaluate({
      seniMode: "single",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
        {
          discipline: "seni",
          athleteId: "a2",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("SENI_SINGLE_LIMIT");
  });

  test("seni multiple mengizinkan dua kategori berbeda", () => {
    const result = evaluate({
      seniMode: "multiple",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
      ],
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test("anggota tim yang juga terdaftar individual di mode single ditolak", () => {
    const result = evaluate({
      seniMode: "single",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
        {
          discipline: "seni",
          athleteId: "a3",
          seniCategoryId: "s2",
          participantIds: ["a1", "a3"],
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("SENI_SINGLE_LIMIT");
  });

  test("seni multiple menolak kategori yang sama dua kali untuk atlet sama", () => {
    const result = evaluate({
      seniMode: "multiple",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a3"],
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("SENI_DUPLIKAT");
  });

  test("jenkel tidak cocok ditolak", () => {
    const result = evaluate({
      entries: [{ discipline: "tanding", athleteId: "a1", classId: "c3" }],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("JENKEL_TIDAK_COCOK");
  });

  test("kelas nonaktif dan tidak dikenal ditolak", () => {
    const result = evaluate({
      entries: [
        { discipline: "tanding", athleteId: "a1", classId: "c-off" },
        { discipline: "tanding", athleteId: "a1", classId: "tidak-ada" },
      ],
    });

    // One athlete, two tanding selections also triggers TANDING_GANDA.
    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("KELAS_NONAKTIF");
    expect(codes(result)).toContain("KELAS_TIDAK_DITEMUKAN");
  });

  test("anggota tim harus lengkap sesuai team_size dan tanpa duplikat", () => {
    const result = evaluate({
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s3",
          participantIds: ["a1", "a2"],
        },
      ],
    });

    expect(result.ok).toBe(false);
    expect(codes(result)).toContain("UKURAN_TIM");

    const duplicate = evaluate({
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a1"],
        },
      ],
    });
    expect(codes(duplicate)).toContain("ANGGOTA_DUPLIKAT");
  });

  test("seleksi valid lolos", () => {
    const result = evaluate({
      seniMode: "single",
      entries: [
        { discipline: "tanding", athleteId: "a1", classId: "c1" },
        {
          discipline: "seni",
          athleteId: "a2",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
      ],
    });

    expect(result.ok).toBe(true);
  });

  test("single_entry menolak tanding + seni pada atlet yang sama", () => {
    const result = evaluate({
      registrationScope: "single_entry",
      entries: [
        { discipline: "tanding", athleteId: "a1", classId: "c1" },
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
      ],
    });
    expect(codes(result)).toContain("SATU_ENTRI_SAJA");
  });

  test("single_entry menolak dua kategori seni walau seniMode multiple", () => {
    const result = evaluate({
      registrationScope: "single_entry",
      seniMode: "multiple",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
      ],
    });
    expect(codes(result)).toContain("SATU_ENTRI_SAJA");
  });

  test("single_entry menolak anggota tim yang juga terdaftar tanding", () => {
    const result = evaluate({
      registrationScope: "single_entry",
      entries: [
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s2",
          participantIds: ["a1", "a2"],
        },
        { discipline: "tanding", athleteId: "a2", classId: "c1" },
      ],
    });
    expect(codes(result)).toContain("SATU_ENTRI_SAJA");
  });

  test("single_entry mengizinkan tepat satu entri", () => {
    const result = evaluate({
      registrationScope: "single_entry",
      entries: [{ discipline: "tanding", athleteId: "a1", classId: "c1" }],
    });
    expect(result.ok).toBe(true);
  });

  test("open tetap meloloskan tanding + seni", () => {
    const result = evaluate({
      registrationScope: "open",
      entries: [
        { discipline: "tanding", athleteId: "a1", classId: "c1" },
        {
          discipline: "seni",
          athleteId: "a1",
          seniCategoryId: "s1",
          participantIds: ["a1"],
        },
      ],
    });
    expect(result.ok).toBe(true);
  });
});