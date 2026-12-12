import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "../db/client";
import { getDb } from "../db/client";
import { athlete_profiles } from "../db/schema";
import {
  getUserSubmissionDetail,
  type UserSubmissionDetail,
} from "./queries";
import {
  isUnder18At,
  listSubmissionConsents,
  type SubmissionConsentRow,
} from "./guardian-consent";

export type SubmissionAthlete = typeof athlete_profiles.$inferSelect & {
  consentFileId: string | null;
  isMinor: boolean | null;
};

export async function loadSubmissionDocuments(
  submissionId: string,
  userId: string,
  db: Db = getDb(),
): Promise<{
  detail: UserSubmissionDetail;
  athletes: SubmissionAthlete[];
  consents: SubmissionConsentRow[];
} | null> {
  const detail = await getUserSubmissionDetail(submissionId, userId, db);
  if (!detail) {
    return null;
  }

  const ids = new Set<string>();
  for (const { registration, entries } of detail.registrations) {
    ids.add(registration.athlete_profile_id);
    for (const { members } of entries) {
      for (const member of members) {
        ids.add(member.athlete_profile_id);
      }
    }
  }

  const profiles =
    ids.size === 0
      ? []
      : await db
          .select()
          .from(athlete_profiles)
          .where(
            and(
              eq(athlete_profiles.user_id, userId),
              inArray(athlete_profiles.id, [...ids]),
            ),
          );

  const consents = await listSubmissionConsents(submissionId, db);
  const consentByAthlete = new Map(
    consents.map((row) => [row.athleteProfileId, row.fileId]),
  );

  return {
    detail,
    athletes: profiles
      .map((profile) => ({
        ...profile,
        consentFileId: consentByAthlete.get(profile.id) ?? null,
        isMinor: isUnder18At(profile.tanggal_lahir, detail.event.event_date),
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama, "id")),
    consents,
  };
}
