import { z } from "zod";

const requiredEnv = (name: string) =>
  z.string().trim().min(1, `${name} wajib diisi`);

const envSchema = z.object({
  TURSO_DATABASE_URL: requiredEnv("TURSO_DATABASE_URL"),
  TURSO_AUTH_TOKEN: requiredEnv("TURSO_AUTH_TOKEN"),
  APP_SECRET: requiredEnv("APP_SECRET"),
  TELEGRAM_BOT_TOKEN: requiredEnv("TELEGRAM_BOT_TOKEN"),
  TELEGRAM_CHAT_ID: requiredEnv("TELEGRAM_CHAT_ID"),
  TELEGRAM_ARCHIVE_CHAT_ID: requiredEnv("TELEGRAM_ARCHIVE_CHAT_ID"),
  CRON_SECRET: requiredEnv("CRON_SECRET"),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validate an environment bag. Intentionally does not read `process.env`
 * itself so tests and scripts can pass their own values.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  return envSchema.parse(raw);
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}

/**
 * Lazy `env` object. Importing this module during `next build` must not throw
 * when runtime secrets are absent; values are validated on first access.
 */
export const env: Env = new Proxy({} as Env, {
  get(_target, property) {
    return getEnv()[property as keyof Env];
  },
});
