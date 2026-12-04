"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "../lib/auth/guards";
import { getDb } from "../lib/db/client";
import { events } from "../lib/db/schema";
import {
  RegistrationClaimError,
  RegistrationNotFoundError,
  RegistrationQuotaError,
  RegistrationValidationError,
  RegistrationWindowError,
  saveDraft,
  submitRegistration,
  type AthleteSelection,
} from "../lib/registration/submit";
import {
  SubmissionCancelError,
  SubmissionCancelForbiddenError,
  cancelSubmission,
} from "../lib/registration/cancel";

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
  return "Pendaftaran gagal diproses. Coba lagi.";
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

  let savedDraft = false;

  try {
    if (intent === "draft") {
      await saveDraft({
        userId: auth.user.id,
        eventId: event.id,
        athletes,
      });
      savedDraft = true;
    } else {
      await submitRegistration({
        userId: auth.user.id,
        eventId: event.id,
        athletes,
      });
    }
  } catch (error) {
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
