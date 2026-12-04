import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { createDb } from "../../lib/db/client";
import { migrate } from "../../lib/db/migrate";
import { users } from "../../lib/db/schema";

const ADMIN_PASSWORD = "RahasiaAwal123";

let tempDir: string | undefined;

afterEach(() => {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
    tempDir = undefined;
  }
});

describe("scripts/seed-admin.ts", () => {
  test("membuat admin wajib ganti password tanpa menulis password ke log", async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), "seed-admin-"));
    const url = `file:${path.join(tempDir, "seed.db")}`;
    const db = createDb(url);
    await migrate(db);

    const result = spawnSync("bun", ["scripts/seed-admin.ts"], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        TURSO_DATABASE_URL: url,
        TURSO_AUTH_TOKEN: "token-tes",
        APP_SECRET: "rahasia-tes",
        TELEGRAM_BOT_TOKEN: "bot-tes",
        TELEGRAM_CHAT_ID: "1",
        TELEGRAM_ARCHIVE_CHAT_ID: "2",
        CRON_SECRET: "cron-tes",
        ADMIN_USERNAME: "Admin.Seed",
        ADMIN_PASSWORD,
      },
      encoding: "utf8",
    });

    expect(result.status).toBe(0);

    const output = `${result.stdout}${result.stderr}`;
    expect(output).not.toContain(ADMIN_PASSWORD);

    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.username, "admin.seed"));

    expect(row.is_platform_admin).toBe(1);
    expect(row.must_change_password).toBe(1);
    expect(row.status).toBe("active");
    expect(row.password_hash.startsWith("scrypt$")).toBe(true);
  });
});
