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
} from "../lib/registration/submit";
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
  let savedDraft = false;
  let letterFileId: string | undefined;

  try {
    if (intent === "draft") {
      await saveDraft({
        userId: auth.user.id,
        eventId: event.id,
        teamName,
        athletes,
      });
      savedDraft = true;
    } else {
      const config = await loadConfig(auth.user.id, event.id, db);
      assertEventOpen(config, new Date(), true);

      const letter = await prepareRecommendationLetter(
        formData,
        auth.user.id,
        event,
      );
      if (letter.error) {
        return { error: letter.error };
      }
      letterFileId = letter.fileId;

      await submitRegistration({
        userId: auth.user.id,
        eventId: event.id,
        teamName,
        recommendationFileId: letter.fileId,
        athletes,
      });
    }
  } catch (error) {
    await cleanupRecommendationLetter(letterFileId);
    return { error: messageFor(error) };
  }

  revalidatePath("/akun");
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
  const shouldUploadLetter = !(
    submission.status === "draft" && intent === "draft"
  );
  let letterFileId: string | undefined;

  try {
    if (shouldUploadLetter) {
      const config = await loadConfig(auth.user.id, submission.event_id, db);
      assertEventOpen(config, new Date(), true);

      const letter = await prepareRecommendationLetter(
        formData,
        auth.user.id,
        event,
      );
      if (letter.error) {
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
          athletes,
        });
      } else {
        await submitRegistration({
          userId: auth.user.id,
          eventId: submission.event_id,
          submissionId,
          teamName,
          recommendationFileId: letterFileId,
          athletes,
        });
      }
    } else {
      await updateSubmission(submissionId, {
        userId: auth.user.id,
        teamName,
        recommendationFileId: letterFileId,
        athletes,
      });
    }
  } catch (error) {
    await cleanupRecommendationLetter(letterFileId);
    return { error: messageFor(error) };
  }

  revalidatePath("/akun");
  revalidatePath("/akun/pendaftaran");
  revalidatePath(`/akun/pendaftaran/${submissionId}`);
  redirect(`/akun/pendaftaran/${submissionId}?updated=1`);
}
