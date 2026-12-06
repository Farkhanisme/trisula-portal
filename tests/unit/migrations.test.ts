import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const migrationsDir = path.join(process.cwd(), "lib/db/migrations");
const journal = JSON.parse(
  readFileSync(path.join(migrationsDir, "meta/_journal.json"), "utf8"),
) as { entries: Array<{ idx: number; tag: string }> };

test("setiap file migrasi SQL terdaftar di journal", () => {
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .map((file) => file.replace(/\.sql$/, ""))
    .sort();
  const tags = journal.entries.map((entry) => entry.tag).sort();

  expect(tags).toEqual(files);
});

test("idx journal unik dan berurutan menaik", () => {
  const idxs = journal.entries.map((entry) => entry.idx);
  expect(new Set(idxs).size).toBe(idxs.length);
  expect(idxs).toEqual([...idxs].sort((a, b) => a - b));
});
