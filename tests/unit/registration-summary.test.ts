import { expect, test } from "bun:test";
import { summarizeSubmissions } from "../../lib/registration/summary";

test("menghitung total, menunggu verifikasi, dan tagihan belum lunas", () => {
  const summary = summarizeSubmissions([
    { status: "submitted", invoiceStatus: "unpaid" },
    { status: "draft", invoiceStatus: null },
    { status: "verified", invoiceStatus: "paid" },
  ]);
  expect(summary).toEqual({ total: 3, awaiting: 1, unpaid: 1 });
});
