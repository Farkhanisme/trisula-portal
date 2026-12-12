import { describe, expect, test } from "bun:test";
import { resolveStoredSharedFields } from "../../lib/registration/shared-fields";

const empty = { kontingen: null, pelatih: null, noPelatih: null };

describe("resolveStoredSharedFields", () => {
  test("memakai kolom submission bila sudah terisi", () => {
    const result = resolveStoredSharedFields(
      {
        kontingen: "PAC Baru",
        pelatih: "Pelatih Baru",
        noPelatih: "081200000000",
      },
      [
        {
          kontingen: "PAC Lama",
          pelatih: "Pelatih Lama",
          noPelatih: "081211111111",
        },
      ],
    );

    expect(result.fields).toEqual({
      kontingen: "PAC Baru",
      pelatih: "Pelatih Baru",
      noPelatih: "081200000000",
    });
    expect(result.hasLegacyConflict).toBe(false);
  });

  test("memakai tuple snapshot pertama untuk data lama", () => {
    const result = resolveStoredSharedFields(empty, [
      empty,
      {
        kontingen: "PAC Lama",
        pelatih: "Pelatih Lama",
        noPelatih: "081211111111",
      },
    ]);

    expect(result.fields).toEqual({
      kontingen: "PAC Lama",
      pelatih: "Pelatih Lama",
      noPelatih: "081211111111",
    });
    expect(result.hasLegacyConflict).toBe(false);
  });

  test("menandai konflik dan tidak mencampur field antar atlet", () => {
    const result = resolveStoredSharedFields(empty, [
      {
        kontingen: "PAC A",
        pelatih: "Pelatih A",
        noPelatih: "081211111111",
      },
      {
        kontingen: "PAC B",
        pelatih: "Pelatih B",
        noPelatih: "081222222222",
      },
    ]);

    expect(result.fields).toEqual({
      kontingen: "PAC A",
      pelatih: "Pelatih A",
      noPelatih: "081211111111",
    });
    expect(result.hasLegacyConflict).toBe(true);
  });

  test("field kosong pada tuple sumber tetap null", () => {
    const result = resolveStoredSharedFields(empty, [
      empty,
      {
        kontingen: "PAC Lama",
        pelatih: null,
        noPelatih: null,
      },
    ]);

    expect(result.fields).toEqual({
      kontingen: "PAC Lama",
      pelatih: null,
      noPelatih: null,
    });
    expect(result.hasLegacyConflict).toBe(false);
  });
});
