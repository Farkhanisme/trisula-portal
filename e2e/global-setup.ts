import { createClient } from "@libsql/client";
import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { hashPassword } from "../lib/auth/password";

export const ADMIN_USERNAME = "platform.admin";
export const ADMIN_PASSWORD = "AdminAwal123";

const dbFile = path.join(process.cwd(), "e2e.db");
const migrationFiles = [
  "0001_init.sql",
  "0002_quota_triggers.sql",
  "0003_recommendation_letter.sql",
  "0004_event_poster.sql",
  "0005_bored_patriot.sql",
  "0006_absent_skaar.sql",
  "0007_typical_thunderbird.sql",
];

export default async function globalSetup() {
  rmSync(dbFile, { force: true });
  rmSync(`${dbFile}-journal`, { force: true });
  rmSync(`${dbFile}-wal`, { force: true });
  rmSync(`${dbFile}-shm`, { force: true });

  const client = createClient({ url: `file:${dbFile}` });

  for (const file of migrationFiles) {
    const sql = readFileSync(
      path.join(process.cwd(), "lib/db/migrations", file),
      "utf8",
    );
    await client.executeMultiple(sql);
  }

  // E2E fixtures predate the athlete document fields. Fill only null columns so
  // existing specs keep working; feature tests can insert explicit values,
  // including a minor birth date that requires a guardian consent.
  await client.executeMultiple(`
    CREATE TRIGGER IF NOT EXISTS e2e_fill_user_phone
    AFTER INSERT ON users
    WHEN NEW.contact_phone IS NULL
    BEGIN
      UPDATE users SET contact_phone = '081234567890' WHERE id = NEW.id;
    END;
    CREATE TRIGGER IF NOT EXISTS e2e_fill_athlete_docs
    AFTER INSERT ON athlete_profiles
    WHEN NEW.tanggal_lahir IS NULL OR NEW.no_kk IS NULL OR NEW.alamat IS NULL
    BEGIN
      UPDATE athlete_profiles
      SET tanggal_lahir = COALESCE(NEW.tanggal_lahir, '2000-01-01'),
          no_kk = COALESCE(NEW.no_kk, '0000000000000000'),
          alamat = COALESCE(NEW.alamat, 'Alamat uji coba')
      WHERE id = NEW.id;
    END;
  `);

  const now = new Date().toISOString();
  await client.execute({
    sql: `INSERT INTO users
      (id, username, password_hash, display_name, is_platform_admin, must_change_password, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, 1, 'active', ?, ?)`,
    args: [
      "01E2EADMIN0000000000000000",
      ADMIN_USERNAME,
      await hashPassword(ADMIN_PASSWORD),
      "Platform Admin",
      now,
      now,
    ],
  });

  await client.close();
}
