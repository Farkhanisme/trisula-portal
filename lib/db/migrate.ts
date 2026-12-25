import initSql from "./migrations/0001_init.sql" with { type: "text" };
import quotaSql from "./migrations/0002_quota_triggers.sql" with { type: "text" };
import recommendationLetterSql from "./migrations/0003_recommendation_letter.sql" with { type: "text" };
import eventPosterSql from "./migrations/0004_event_poster.sql" with { type: "text" };
import registrationScopeSql from "./migrations/0005_bored_patriot.sql" with { type: "text" };
import athleteDocsSql from "./migrations/0006_absent_skaar.sql" with { type: "text" };
import sharedDelegationSql from "./migrations/0007_typical_thunderbird.sql" with { type: "text" };
import schoolGradePoolSql from "./migrations/0008_light_invisible_woman.sql" with { type: "text" };
import type { Db } from "./client";

/**
 * Apply the schema migrations. Used by tests and by the bootstrap script; the
 * production database is migrated with `drizzle-kit migrate`.
 */
export async function migrate(db: Db): Promise<void> {
  await db.$client.executeMultiple(initSql);
  await db.$client.executeMultiple(quotaSql);
  await db.$client.executeMultiple(recommendationLetterSql);
  await db.$client.executeMultiple(eventPosterSql);
  await db.$client.executeMultiple(registrationScopeSql);
  await db.$client.executeMultiple(athleteDocsSql);
  await db.$client.executeMultiple(sharedDelegationSql);
  await db.$client.executeMultiple(schoolGradePoolSql);
}
