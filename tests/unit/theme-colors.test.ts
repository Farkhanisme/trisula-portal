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

test("menandai nilai warna arbitrer di kelas utilitas", () => {
  expect(
    findLiteralColors(
      'className="bg-[#fff] text-[rgb(10,20,30)] border-[hsl(200,50%,40%)] bg-[oklch(0.7_0.1_200)]"',
    ),
  ).toEqual([
    "bg-[#fff]",
    "text-[rgb(10,20,30)]",
    "border-[hsl(200,50%,40%)]",
    "bg-[oklch(0.7_0.1_200)]",
  ]);
});

test("mengizinkan nilai arbitrer non-warna", () => {
  expect(
    findLiteralColors(
      'className="tracking-[0.25em] w-[18rem] text-[0.95rem] bg-[url(/logo.svg)]"',
    ),
  ).toEqual([]);
});
