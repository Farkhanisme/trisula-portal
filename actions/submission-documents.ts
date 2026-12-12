"use server";

import type { BatchItem } from "drizzle-orm/batch";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ulid } from "ulid";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  athlete_profiles,
  audit_logs,
  registrations,
  submission_athlete_consents,
  submissions,
  users,
} from "@/lib/db/schema";
import {
  assertAlamat,
  assertNoKk,
  assertTanggalLahir,
} from "@/lib/validation/athlete";
import { isValidPhone } from "@/lib/validation/contact";
import { guardianConsentStatements, type GuardianConsentMap } from "@/lib/registration/submit";
import {
  GuardianConsentError,
  deleteGuardianConsent,
  saveGuardianConsent,
} from "@/lib/registration/guardian-consent";
import { loadSubmissionDocuments } from "@/lib/registration/submission-docs";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function go(submissionId: string, query: string): never {
  redirect(`/akun/pendaftaran/${submissionId}/dokumen?${query}`);
}

async function cleanupConsents(fileIds: string[]): Promise<void> {
  for (const fileId of fileIds) {
    try {
      await deleteGuardianConsent(fileId);
    } catch {
      // Best-effort cleanup; never mask the original error.
    }
  }
}

export async function completeSubmissionDocumentsAction(
  formData: FormData,
): Promise<void> {
  const auth = await requireUser();
  const submissionId = field(formData, "submission_id");
  const db = getDb();

  if (!submissionId) {
    redirect("/akun/pendaftaran");
  }

  const loaded = await loadSubmissionDocuments(
    submissionId,
    auth.user.id,
    db,
  );
  if (!loaded) {
    redirect("/akun/pendaftaran");
  }

  if (loaded.detail.submission.status === "cancelled") {
    go(submissionId, "error=batal");
  }

  const phone = field(formData, "contact_phone");
  if (!isValidPhone(phone)) {
    go(submissionId, "error=telepon");
  }

  const updates = new Map<
    string,
    { noKk: string | null; alamat: string; tanggalLahir: string }
  >();

  for (const athlete of loaded.athletes) {
    try {
      const noKkValue = field(formData, `no_kk_${athlete.id}`);
      updates.set(athlete.id, {
        noKk: noKkValue ? assertNoKk(noKkValue) : null,
        alamat: assertAlamat(field(formData, `alamat_${athlete.id}`)),
        tanggalLahir: assertTanggalLahir(
          field(formData, `tanggal_lahir_${athlete.id}`),
        ),
      });
    } catch {
      go(submissionId, "error=data");
    }
  }

  const existingConsents: GuardianConsentMap = Object.fromEntries(
    loaded.consents.map((row) => [row.athleteProfileId, row.fileId]),
  );
  const finalConsents: GuardianConsentMap = { ...existingConsents };
  const uploaded: string[] = [];

  try {
    for (const athlete of loaded.athletes) {
      const file = formData.get(`guardian_consent_${athlete.id}`);

      if (file instanceof File && file.size > 0) {
        const saved = await saveGuardianConsent({
          bytes: new Uint8Array(await file.arrayBuffer()),
          filename: file.name,
          mime: file.type,
          userId: auth.user.id,
          organizerId: loaded.detail.event.organizer_id,
          eventId: loaded.detail.event.id,
        });
        finalConsents[athlete.id] = saved.fileId;
        uploaded.push(saved.fileId);
        continue;
      }

      if (athlete.isMinor === true && !existingConsents[athlete.id]) {
        await cleanupConsents(uploaded);
        go(submissionId, "error=persetujuan");
      }
    }
  } catch (error) {
    await cleanupConsents(uploaded);
    if (error instanceof GuardianConsentError) {
      go(submissionId, "error=persetujuan");
    }
    go(submissionId, "error=gagal");
  }

  const now = new Date().toISOString();
  const participantIds = new Set(loaded.athletes.map((athlete) => athlete.id));

  for (const athleteId of Object.keys(finalConsents)) {
    if (!participantIds.has(athleteId)) {
      delete finalConsents[athleteId];
    }
  }

  const statements: BatchItem<"sqlite">[] = [
    db
      .update(users)
      .set({ contact_phone: phone, updated_at: now })
      .where(eq(users.id, auth.user.id)),
    db
      .update(submissions)
      .set({
        registrant_name: auth.user.display_name,
        registrant_username: auth.user.username,
        registrant_phone: phone,
        updated_at: now,
      })
      .where(eq(submissions.id, submissionId)),
    db
      .delete(submission_athlete_consents)
      .where(eq(submission_athlete_consents.submission_id, submissionId)),
  ];

  for (const [athleteId, values] of updates) {
    statements.push(
      db
        .update(athlete_profiles)
        .set({
          no_kk: values.noKk,
          alamat: values.alamat,
          tanggal_lahir: values.tanggalLahir,
          updated_at: now,
        })
        .where(eq(athlete_profiles.id, athleteId)),
      db
        .update(registrations)
        .set({
          snapshot_no_kk: values.noKk,
          snapshot_alamat: values.alamat,
          snapshot_tanggal_lahir: values.tanggalLahir,
          updated_at: now,
        })
        .where(
          and(
            eq(registrations.submission_id, submissionId),
            eq(registrations.athlete_profile_id, athleteId),
          ),
        ),
    );
  }

  statements.push(
    ...guardianConsentStatements(db, submissionId, finalConsents, now),
  );

  statements.push(
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: auth.user.id,
      actor_role: "registrant",
      organizer_id: loaded.detail.event.organizer_id,
      event_id: loaded.detail.event.id,
      action: "submission.documents.complete",
      target_type: "submission",
      target_id: submissionId,
      meta_json: JSON.stringify({
        athletes: updates.size,
        consents: Object.keys(finalConsents).length,
      }),
      created_at: now,
    }),
  );

  try {
    await db.batch(
      statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
    );
  } catch {
    await cleanupConsents(uploaded);
    go(submissionId, "error=gagal");
  }

  const finalFileIds = new Set(Object.values(finalConsents));
  const orphaned = loaded.consents
    .map((row) => row.fileId)
    .filter((fileId) => !finalFileIds.has(fileId));
  await cleanupConsents(orphaned);

  revalidatePath("/akun");
  revalidatePath("/akun/pendaftaran");
  revalidatePath(`/akun/pendaftaran/${submissionId}`);
  revalidatePath(`/akun/pendaftaran/${submissionId}/dokumen`);
  revalidatePath(`/org/event/${loaded.detail.event.id}/verifikasi`);

  go(submissionId, "updated=1");
}
