import initSql from "./migrations/0001_init.sql" with { type: "text" };
import type { Db } from "./client";

/**
 * Apply the initial schema. Used by tests and by the bootstrap script; the
 * production database is migrated with `drizzle-kit migrate`.
 */
export async function migrate(db: Db): Promise<void> {
  await db.$client.executeMultiple(initSql);
}
