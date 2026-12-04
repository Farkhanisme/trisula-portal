import { describe, expect, test } from "bun:test";
import { parseEnv } from "../../lib/env";

function validEnvWithoutAdmin() {
  return {
    TURSO_DATABASE_URL: "libsql://contoh.turso.io",
    TURSO_AUTH_TOKEN: "token-turso",
    APP_SECRET: "rahasia-aplikasi",
    TELEGRAM_BOT_TOKEN: "123456:token-bot",
    TELEGRAM_CHAT_ID: "-1001000000001",
    TELEGRAM_ARCHIVE_CHAT_ID: "-1001000000002",
    CRON_SECRET: "rahasia-cron",
  };
}

describe("parseEnv", () => {
  test("env menolak variabel wajib yang kosong", () => {
    expect(() => parseEnv({})).toThrow(/TURSO_DATABASE_URL/);
  });

  test("env menolak nilai wajib yang string kosong", () => {
    expect(() =>
      parseEnv({ ...validEnvWithoutAdmin(), TURSO_AUTH_TOKEN: "   " }),
    ).toThrow(/TURSO_AUTH_TOKEN/);
  });

  test("env tidak mewajibkan ADMIN_USERNAME/ADMIN_PASSWORD", () => {
    const env = parseEnv(validEnvWithoutAdmin());

    expect(env.TURSO_DATABASE_URL).toBe("libsql://contoh.turso.io");
    expect(env).not.toHaveProperty("ADMIN_USERNAME");
    expect(env).not.toHaveProperty("ADMIN_PASSWORD");
  });
});
