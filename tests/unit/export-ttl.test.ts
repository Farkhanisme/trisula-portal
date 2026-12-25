import { describe, expect, test } from "bun:test";
import { formatBirthDate, formatExportTtl } from "../../lib/export/ttl";

describe("formatExportTtl", () => {
  test("menggabungkan tempat lahir dan tanggal lahir ISO ke DD-MM-YYYY", () => {
    expect(formatExportTtl("Bandung", "2010-01-01")).toBe(
      "Bandung, 01-01-2010",
    );
    expect(formatBirthDate("2001-02-03")).toBe("03-02-2001");
  });

  test("data lama yang sudah memuat tanggal tidak digandakan", () => {
    expect(formatExportTtl("Bandung, 01-01-2010", "2010-01-01")).toBe(
      "Bandung, 01-01-2010",
    );
    expect(formatExportTtl("Bandung, 2010-01-01", "2010-01-01")).toBe(
      "Bandung, 2010-01-01",
    );
    expect(formatExportTtl("Bandung, 1 Januari 2010", "2010-01-01")).toBe(
      "Bandung, 1 Januari 2010",
    );
  });

  test("nilai kosong dan spasi ditangani", () => {
    expect(formatExportTtl("  Bandung  ", " 2010-01-01 ")).toBe(
      "Bandung, 01-01-2010",
    );
    expect(formatExportTtl("Bandung", null)).toBe("Bandung");
    expect(formatExportTtl(null, "2010-01-01")).toBe("01-01-2010");
    expect(formatExportTtl("", "")).toBe("");
  });
});
