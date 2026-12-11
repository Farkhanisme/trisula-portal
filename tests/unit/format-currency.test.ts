import { expect, test } from "bun:test";
import { formatRupiah } from "../../lib/format/currency";

test("format rupiah tanpa desimal", () => {
  expect(formatRupiah(150000)).toBe("Rp 150.000");
  expect(formatRupiah(0)).toBe("Rp 0");
});
