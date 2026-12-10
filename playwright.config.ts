import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

const e2eDb = `file:${path.join(process.cwd(), "e2e.db")}`;

const e2eEnv = {
  TURSO_DATABASE_URL: e2eDb,
  TURSO_AUTH_TOKEN: "e2e-token",
  APP_SECRET: "e2e-app-secret",
  TELEGRAM_BOT_TOKEN: "e2e-bot-token",
  TELEGRAM_CHAT_ID: "1",
  TELEGRAM_ARCHIVE_CHAT_ID: "2",
  CRON_SECRET: "e2e-cron-secret",
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  // The Next dev server can briefly suspend/stall requests late in the full
  // run; retry once so a transient navigation failure does not fail the suite.
  retries: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  webServer: [
    {
      command: "bun e2e/mock-telegram.ts",
      url: "http://127.0.0.1:3101/health",
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // Seed/migrate the E2E database before Next starts. Playwright waits
      // for the webServer `url` before running globalSetup, so putting this
      // in globalSetup deadlocks on a database-dependent homepage.
      command: "bun e2e/prepare-db.ts && bun run dev --port 3100",
      url: "http://127.0.0.1:3100",
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        ...process.env,
        ...e2eEnv,
        TELEGRAM_API_BASE: "http://127.0.0.1:3101",
      },
    },
  ],
});
