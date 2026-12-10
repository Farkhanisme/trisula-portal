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
