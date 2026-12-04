"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";
import {
  InvoiceStateError,
  InvoiceValidationError,
  rejectInvoice,
  verifyInvoice,
} from "../lib/invoice/state";
import {
  RegistrationForbiddenError,
  RegistrationStateError,
  correctEntry,
  rejectRegistration,
  verifyRegistration,
} from "../lib/registration/release";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function requestIp(): Promise<string | null> {
  try {
    const requestHeaders = await headers();
    const forwarded = requestHeaders.get("x-forwarded-for");
    if (forwarded) {
      return forwarded.split(",")[0].trim();
    }
    return requestHeaders.get("x-real-ip");
  } catch {
    return null;
  }
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

export async function verifyRegistrationAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const registrationId = field(formData, "registration_id");
  const submissionId = field(formData, "submission_id");
  const path = `/org/event/${eventId}/verifikasi/${submissionId}`;
  const context = await requireOrganizerMutation(eventId);

  if (!registrationId) {
    redirect(path);
  }

  try {
    await verifyRegistration(registrationId, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof RegistrationStateError) fail(path, "status");
    if (error instanceof RegistrationForbiddenError) fail(path, "akses");
    fail(path, "gagal");
  }

  revalidatePath(path);
  revalidatePath(`/org/event/${eventId}/verifikasi`);
  redirect(`${path}?verified=1`);
}

export async function rejectRegistrationAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const registrationId = field(formData, "registration_id");
  const submissionId = field(formData, "submission_id");
  const reason = field(formData, "reason");
  const path = `/org/event/${eventId}/verifikasi/${submissionId}`;
  const context = await requireOrganizerMutation(eventId);

  if (!registrationId) {
    redirect(path);
  }

  try {
    await rejectRegistration(registrationId, reason, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof RegistrationStateError) fail(path, "status");
    if (error instanceof RegistrationForbiddenError) fail(path, "akses");
    fail(path, "gagal");
  }

  revalidatePath(path);
  revalidatePath(`/org/event/${eventId}/verifikasi`);
  redirect(`${path}?rejected=1`);
}
export async function correctEntryAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const entryId = field(formData, "entry_id");
  const submissionId = field(formData, "submission_id");
  const newCategoryId = field(formData, "new_category_id");
  const path = `/org/event/${eventId}/verifikasi/${submissionId}`;
  const context = await requireOrganizerMutation(eventId);

  if (!entryId || !newCategoryId) {
    redirect(path);
  }

  try {
    await correctEntry(entryId, newCategoryId, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof RegistrationStateError) fail(path, "correct");
    if (error instanceof RegistrationForbiddenError) fail(path, "akses");
    fail(path, "gagal");
  }

  revalidatePath(path);
  revalidatePath(`/org/event/${eventId}/verifikasi`);
  redirect(`${path}?corrected=1`);
}

export async function verifyInvoiceAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const submissionId = field(formData, "submission_id");
  const invoiceId = field(formData, "invoice_id");
  const path = `/org/event/${eventId}/verifikasi/${submissionId}`;
  const context = await requireOrganizerMutation(eventId);

  if (!invoiceId) {
    redirect(path);
  }

  try {
    await verifyInvoice(invoiceId, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
    });
  } catch (error) {
    if (error instanceof InvoiceStateError) fail(path, "invoice_status");
    fail(path, "invoice_gagal");
  }

  revalidatePath(path);
  redirect(`${path}?paid=1`);
}

export async function rejectInvoiceAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const submissionId = field(formData, "submission_id");
  const invoiceId = field(formData, "invoice_id");
  const reason = field(formData, "reason");
  const path = `/org/event/${eventId}/verifikasi/${submissionId}`;
  const context = await requireOrganizerMutation(eventId);

  if (!invoiceId) {
    redirect(path);
  }

  try {
    await rejectInvoice(invoiceId, reason, {
      actorUserId: context.user.id,
      isPlatformAdmin: context.user.is_platform_admin === 1,
    });
  } catch (error) {
    if (error instanceof InvoiceValidationError) fail(path, "invoice_validasi");
    if (error instanceof InvoiceStateError) fail(path, "invoice_status");
    fail(path, "invoice_gagal");
  }

  revalidatePath(path);
  redirect(`${path}?invoice_rejected=1`);
}
