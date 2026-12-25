import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createDb } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";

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

test("migrasi 0008 menambah kelas_sekolah, pool_enabled, snapshot_kelas_sekolah", async () => {
  const db = createDb(":memory:");
  await migrate(db);
  const columns = async (table: string) => {
    const result = await db.$client.execute(`PRAGMA table_info(${table})`);
    return result.rows.map((row) => String(row.name));
  };
  expect(await columns("athlete_profiles")).toContain("kelas_sekolah");
  expect(await columns("event_age_categories")).toContain("pool_enabled");
  expect(await columns("registrations")).toContain("snapshot_kelas_sekolah");
  const poolDefault = await db.$client.execute(
    "SELECT dflt_value FROM pragma_table_info('event_age_categories') WHERE name = 'pool_enabled'",
  );
  expect(String(poolDefault.rows[0]?.dflt_value)).toBe("0");
});

test("migrasi 0008 menormalkan dan mendeduplikasi scope klaim NIK lama", async () => {
  const db = createDb(":memory:");
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files.filter((file) => file < "0008")) {
    await db.$client.executeMultiple(
      readFileSync(path.join(migrationsDir, file), "utf8"),
    );
  }
  const now = "2026-12-01T00:00:00.000Z";
  await db.$client.executeMultiple(`
    PRAGMA foreign_keys = OFF;
    INSERT INTO users (id, username, password_hash, display_name, created_at, updated_at)
      VALUES ('u1', 'u1', 'scrypt$x', 'U1', '${now}', '${now}');
    INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES ('o1', 'O1', 'o1', 'approved', '${now}', '${now}');
    INSERT INTO events (id, organizer_id, slug, name, seni_mode, created_at, updated_at)
      VALUES ('e1', 'o1', 'e1', 'E1', 'multiple', '${now}', '${now}');
    INSERT INTO event_seni_categories
      (id, event_id, age_category_id, jenkel, name, kategori_seni, team_size, created_at, updated_at)
      VALUES ('sc1', 'e1', 'ac1', 'Putra', 'Beregu Putra', 'BEREGU', 3, '${now}', '${now}');
    INSERT INTO submissions (id, event_id, user_id, status, created_at, updated_at)
      VALUES ('s1', 'e1', 'u1', 'submitted', '${now}', '${now}');
    INSERT INTO registrations
      (id, submission_id, event_id, athlete_profile_id, snapshot_nama, snapshot_nik, snapshot_jenkel, status, created_at, updated_at)
      VALUES ('r1', 's1', 'e1', 'ap1', 'A', '1111111111111111', 'Putra', 'verified', '${now}', '${now}');
    INSERT INTO registration_entries
      (id, registration_id, discipline, tanding_class_id, seni_category_id, snapshot_category_name, snapshot_age_category, snapshot_jenkel, fee_amount, created_at, updated_at)
      VALUES ('re1', 'r1', 'tanding', 'tc1', NULL, 'A', 'Usia Dini', 'Putra', 0, '${now}', '${now}');
    INSERT INTO registration_entries
      (id, registration_id, discipline, seni_category_id, snapshot_category_name, snapshot_age_category, snapshot_jenkel, fee_amount, created_at, updated_at)
      VALUES ('re2', 'r1', 'seni', 'sc1', 'Beregu Putra', 'Usia Dini', 'Putra', 0, '${now}', '${now}');
    INSERT INTO event_athlete_claims (id, event_id, nik, scope_key, registration_entry_id, created_at)
      VALUES ('c1', 'e1', '1111111111111111', 'tanding:tc1', 're1', '${now}'),
             ('c2', 'e1', '1111111111111111', 'tanding:tc2', 're1', '${now}'),
             ('c3', 'e1', '1111111111111111', 'seni:sc1', 're2', '${now}');
  `);
  await db.$client.executeMultiple(
    readFileSync(path.join(migrationsDir, files.find((file) => file.startsWith("0008"))!), "utf8"),
  );
  const claims = await db.$client.execute(
    "SELECT id, scope_key FROM event_athlete_claims ORDER BY id",
  );
  expect(claims.rows.map((row) => ({ id: row.id, scope_key: row.scope_key }))).toEqual([
    { id: "c1", scope_key: "tanding" },
    { id: "c3", scope_key: "seni:BEREGU" },
  ]);
});
