"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation, requireUser } from "../lib/auth/guards";
import { getDb } from "../lib/db/client";
import { events, submissions } from "../lib/db/schema";
import {
  RegistrationClaimError,
  RegistrationNotFoundError,
  RegistrationQuotaError,
  RegistrationValidationError,
  RegistrationWindowError,
  assertEventOpen,
  loadConfig,
  saveDraft,
  submitRegistration,
  type AthleteSelection,
  type GuardianConsentMap,
  type LoadedConfig,
  type RegistrantSnapshot,
} from "../lib/registration/submit";
import {
  assertParticipantProfiles,
  minorParticipantIds,
} from "../lib/registration/document-requirements";
import {
  GuardianConsentError,
  deleteGuardianConsent,
  listSubmissionConsents,
  saveGuardianConsent,
} from "../lib/registration/guardian-consent";
import { isValidPhone } from "../lib/validation/contact";
import {
  SubmissionCancelError,
  SubmissionCancelForbiddenError,
  cancelSubmission,
  organizerCancelSubmission,
} from "../lib/registration/cancel";
import {
  SubmissionNotFoundError as UpdateSubmissionNotFoundError,
  SubmissionStateError as UpdateSubmissionStateError,
  updateSubmission,
} from "../lib/registration/update";
import {
  RecommendationLetterError,
  deleteRecommendationLetter,
  saveRecommendationLetter,
} from "../lib/registration/letter";

export type RegistrationActionState = { error?: string } | null;

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseAthletes(raw: string): AthleteSelection[] | null {
  try {
    const parsed = JSON.parse(raw) as AthleteSelection[];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function messageFor(error: unknown): string {
  if (error instanceof RegistrationWindowError) return error.message;
  if (error instanceof RegistrationQuotaError) return error.message;
  if (error instanceof RegistrationClaimError) return error.message;
  if (error instanceof RegistrationValidationError) {
    return error.errors.map((item) => item.message).join("; ");
  }
  if (error instanceof RegistrationNotFoundError) return error.message;
  if (error instanceof UpdateSubmissionStateError) return error.message;
  if (error instanceof UpdateSubmissionNotFoundError) {
    return "Pengajuan tidak ditemukan.";
  }
  return "Pendaftaran gagal diproses. Coba lagi.";
}

async function prepareRecommendationLetter(
  formData: FormData,
  userId: string,
  event: { id: string; organizer_id: string },
): Promise<{ fileId?: string; error?: string }> {
  const file = formData.get("recommendation_letter");
  if (!(file instanceof File) || file.size === 0) {
    return {};
  }

  try {
    const saved = await saveRecommendationLetter({
      bytes: new Uint8Array(await file.arrayBuffer()),
      filename: file.name,
      mime: file.type,
      userId,
      organizerId: event.organizer_id,
      eventId: event.id,
    });
    return { fileId: saved.fileId };
  } catch (error) {
    if (error instanceof RecommendationLetterError) {
      return { error: error.message };
    }
    return { error: "Gagal mengunggah surat rekomendasi. Coba lagi." };
  }
}

async function cleanupRecommendationLetter(fileId?: string): Promise<void> {
  if (!fileId) return;
  try {
    await deleteRecommendationLetter(fileId);
  } catch {
    // Best-effort cleanup; never mask the original submission error.
  }
}

async function prepareGuardianConsents(
  formData: FormData,
  input: {
    userId: string;
    config: LoadedConfig;
    athletes: AthleteSelection[];
    existing?: GuardianConsentMap;
  },
): Promise<{ consents: GuardianConsentMap; uploaded: string[]; error?: string }> {
  const minorIds = minorParticipantIds(input.config, input.athletes);
  const consents: GuardianConsentMap = {};
  const uploaded: string[] = [];

  for (const athleteId of minorIds) {
    const profile = input.config.athleteById.get(athleteId);
    const file = formData.get(`guardian_consent_${athleteId}`);

    if (file instanceof File && file.size > 0) {
      try {
        const saved = await saveGuardianConsent({
          bytes: new Uint8Array(await file.arrayBuffer()),
          filename: file.name,
          mime: file.type,
          userId: input.userId,
          organizerId: input.config.event.organizer_id,
          eventId: input.config.event.id,
        });
        consents[athleteId] = saved.fileId;
        uploaded.push(saved.fileId);
      } catch (error) {
        return {
          consents,
          uploaded,
          error:
            error instanceof GuardianConsentError
              ? error.message
              : `Gagal mengunggah surat persetujuan ${profile?.nama ?? "atlet"}. Coba lagi.`,
        };
      }
      continue;
    }

    const existing = input.existing?.[athleteId];
    if (existing) {
      consents[athleteId] = existing;
      continue;
    }

    return {
      consents,
      uploaded,
      error: `Surat persetujuan wali untuk ${profile?.nama ?? "atlet"} wajib diunggah.`,
    };
  }

  return { consents, uploaded };
}

async function cleanupGuardianConsents(fileIds: string[]): Promise<void> {
  for (const fileId of fileIds) {
    try {
      await deleteGuardianConsent(fileId);
    } catch {
      // Best-effort cleanup; never mask the original submission error.
    }
  }
}

function registrantSnapshot(auth: {
  user: {
    display_name: string;
    username: string;
    contact_phone: string | null;
  };
}): RegistrantSnapshot {
  return {
    name: auth.user.display_name,
    username: auth.user.username,
    phone: auth.user.contact_phone,
  };
}

function phoneError(auth: {
  user: { contact_phone: string | null };
}): string | null {
  const phone = auth.user.contact_phone?.trim();
  if (!phone) {
    return "Lengkapi nomor HP/WhatsApp pendaftar di halaman Akun sebelum mengajukan.";
  }
  if (!isValidPhone(phone)) {
    return "Nomor HP/WhatsApp pendaftar belum valid. Perbarui di halaman Akun.";
  }
  return null;
}

export async function submitRegistrationFormAction(
  _previous: RegistrationActionState,
  formData: FormData,
): Promise<RegistrationActionState> {
  const auth = await requireUser();
  const slug = field(formData, "event_slug");
  const intent = field(formData, "intent");
  const athletes = parseAthletes(field(formData, "payload"));

  if (!slug || !athletes) {
    return { error: "Data pendaftaran tidak valid." };
  }

  const db = getDb();
  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.slug, slug))
    .limit(1);

  if (!event) {
    return { error: "Event tidak ditemukan." };
  }

  const teamName = field(formData, "team_name");
  const kontingen = field(formData, "kontingen");
  const pelatih = field(formData, "pelatih");
  const noPelatih = field(formData, "no_pelatih");
  const registrant = registrantSnapshot(auth);
  let savedDraft = false;
  let letterFileId: string | undefined;
  let consentFileIds: string[] = [];

  try {
    if (intent === "draft") {
      await saveDraft({
        userId: auth.user.id,
        eventId: event.id,
        teamName,
        kontingen,
        pelatih,
        noPelatih,
        registrant,
        athletes,
      });
      savedDraft = true;
    } else {
      const phoneMessage = phoneError(auth);
      if (phoneMessage) {
        return { error: phoneMessage };
      }

      const config = await loadConfig(auth.user.id, event.id, db);
      assertEventOpen(config, new Date(), true);
      assertParticipantProfiles(config, athletes);

      const prepared = await prepareGuardianConsents(formData, {
        userId: auth.user.id,
        config,
        athletes,
      });
      if (prepared.error) {
        await cleanupGuardianConsents(prepared.uploaded);
        return { error: prepared.error };
      }
      consentFileIds = prepared.uploaded;

      const letter = await prepareRecommendationLetter(
        formData,
        auth.user.id,
        event,
      );
      if (letter.error) {
        await cleanupGuardianConsents(consentFileIds);
        return { error: letter.error };
      }
      letterFileId = letter.fileId;

      await submitRegistration({
        userId: auth.user.id,
        eventId: event.id,
        teamName,
        kontingen,
        pelatih,
        noPelatih,
        recommendationFileId: letter.fileId,
        registrant,
        guardianConsents: prepared.consents,
        athletes,
      });
    }
  } catch (error) {
    await cleanupRecommendationLetter(letterFileId);
    await cleanupGuardianConsents(consentFileIds);
    return { error: messageFor(error) };
  }

  revalidatePath("/akun");
  revalidatePath("/akun/pendaftaran");
  revalidatePath(`/event/${slug}`);

  if (savedDraft) {
    redirect(`/event/${slug}/daftar?draft=1`);
  }

  redirect("/akun?daftar=1");
}
export async function cancelSubmissionAction(
  formData: FormData,
): Promise<void> {
  const auth = await requireUser();
  const submissionId = field(formData, "submission_id");
  const reason = field(formData, "reason");
  const path = `/akun/pendaftaran/${submissionId}`;

  if (!submissionId) {
    redirect("/akun/pendaftaran");
  }

  try {
    await cancelSubmission(submissionId, reason, {
      userId: auth.user.id,
    });
  } catch (error) {
    if (error instanceof SubmissionCancelForbiddenError) {
      redirect(`${path}?error=akses`);
    }
    if (error instanceof SubmissionCancelError) {
      redirect(`${path}?error=batal`);
    }
    redirect(`${path}?error=gagal`);
  }

  revalidatePath("/akun");
  revalidatePath("/akun/pendaftaran");
  revalidatePath(path);
  redirect(`${path}?cancelled=1`);
}


export async function organizerCancelSubmissionAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const submissionId = field(formData, "submission_id");
  const reason = field(formData, "reason");
  const context = await requireOrganizerMutation(eventId);
  const detailPath = `/org/event/${eventId}/verifikasi/${submissionId}`;

  if (!eventId || !submissionId) {
    redirect("/org/event");
  }

  try {
    await organizerCancelSubmission(submissionId, reason, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
    });
  } catch (error) {
    if (error instanceof SubmissionCancelForbiddenError) {
      redirect(`${detailPath}?error=akses`);
    }
    if (error instanceof SubmissionCancelError) {
      redirect(`${detailPath}?error=batal`);
    }
    redirect(`${detailPath}?error=gagal`);
  }

  revalidatePath(`/org/event/${eventId}/verifikasi`);
  revalidatePath(detailPath);
  redirect(`/org/event/${eventId}/verifikasi?cancelled=1`);
}


export async function editSubmissionFormAction(
  _previous: RegistrationActionState,
  formData: FormData,
): Promise<RegistrationActionState> {
  const auth = await requireUser();
  const submissionId = field(formData, "submission_id");
  const intent = field(formData, "intent");
  const athletes = parseAthletes(field(formData, "payload"));

  if (!submissionId || !athletes) {
    return { error: "Data pendaftaran tidak valid." };
  }

  const db = getDb();
  const [submission] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);

  if (!submission || submission.user_id !== auth.user.id) {
    return { error: "Pengajuan tidak ditemukan." };
  }

  const [event] = await db
    .select()
    .from(events)
    .where(eq(events.id, submission.event_id))
    .limit(1);
  if (!event) {
    return { error: "Event tidak ditemukan." };
  }

  const teamName = field(formData, "team_name");
  const kontingen = field(formData, "kontingen");
  const pelatih = field(formData, "pelatih");
  const noPelatih = field(formData, "no_pelatih");
  const registrant = registrantSnapshot(auth);
  const existingRows = await listSubmissionConsents(submissionId, db);
  const existingConsents: GuardianConsentMap = Object.fromEntries(
    existingRows.map((row) => [row.athleteProfileId, row.fileId]),
  );
  const shouldProcessDocs = !(
    submission.status === "draft" && intent === "draft"
  );
  let letterFileId: string | undefined;
  let consentFileIds: string[] = [];
  let finalConsents: GuardianConsentMap = {};

  try {
    if (shouldProcessDocs) {
      const phoneMessage = phoneError(auth);
      if (phoneMessage) {
        return { error: phoneMessage };
      }

      const config = await loadConfig(auth.user.id, submission.event_id, db);
      assertEventOpen(config, new Date(), true);
      assertParticipantProfiles(config, athletes);

      const prepared = await prepareGuardianConsents(formData, {
        userId: auth.user.id,
        config,
        athletes,
        existing: existingConsents,
      });
      if (prepared.error) {
        await cleanupGuardianConsents(prepared.uploaded);
        return { error: prepared.error };
      }
      finalConsents = prepared.consents;
      consentFileIds = prepared.uploaded;

      const letter = await prepareRecommendationLetter(
        formData,
        auth.user.id,
        event,
      );
      if (letter.error) {
        await cleanupGuardianConsents(consentFileIds);
        return { error: letter.error };
      }
      letterFileId = letter.fileId;
    }

    if (submission.status === "draft") {
      if (intent === "draft") {
        await saveDraft({
          userId: auth.user.id,
          eventId: submission.event_id,
          submissionId,
          teamName,
          kontingen,
          pelatih,
          noPelatih,
          registrant,
          athletes,
        });
      } else {
        await submitRegistration({
          userId: auth.user.id,
          eventId: submission.event_id,
          submissionId,
          teamName,
          kontingen,
          pelatih,
          noPelatih,
          recommendationFileId: letterFileId,
          registrant,
          guardianConsents: finalConsents,
          athletes,
        });
      }
    } else {
      await updateSubmission(submissionId, {
        userId: auth.user.id,
        teamName,
        kontingen,
        pelatih,
        noPelatih,
        recommendationFileId: letterFileId,
        registrant,
        guardianConsents: finalConsents,
        athletes,
      });
    }
  } catch (error) {
    await cleanupRecommendationLetter(letterFileId);
    await cleanupGuardianConsents(consentFileIds);
    return { error: messageFor(error) };
  }

  if (shouldProcessDocs) {
    const finalFileIds = new Set(Object.values(finalConsents));
    const orphaned = existingRows
      .map((row) => row.fileId)
      .filter((fileId) => !finalFileIds.has(fileId));
    await cleanupGuardianConsents(orphaned);
  }

  revalidatePath("/akun");
  revalidatePath("/akun/pendaftaran");
  revalidatePath(`/akun/pendaftaran/${submissionId}`);
  redirect(`/akun/pendaftaran/${submissionId}?updated=1`);
}
