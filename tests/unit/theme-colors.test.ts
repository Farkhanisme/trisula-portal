import { expect, test } from "bun:test";
import { findLiteralColors } from "../../lib/theme/audit";

test("menandai kelas warna literal", () => {
  expect(findLiteralColors('className="bg-slate-950 text-amber-400 border-slate-800"')).toEqual([
    "bg-slate-950",
    "text-amber-400",
    "border-slate-800",
  ]);
});

test("menandai aksen putih/hitam", () => {
  expect(findLiteralColors('className="bg-white text-black"')).toEqual(["bg-white", "text-black"]);
});

test("mengizinkan token semantik", () => {
  expect(
    findLiteralColors('className="bg-background text-foreground border-border bg-primary-soft text-success"'),
  ).toEqual([]);
});
