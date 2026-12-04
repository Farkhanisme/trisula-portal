"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation, requireUser } from "../lib/auth/guards";
import {
  InvoiceForbiddenError,
  InvoiceNotFoundError,
  InvoiceStateError,
  InvoiceValidationError,
  markCashPaid,
  markCashRejected,
  selectPaymentMethod,
  type PaymentMethod,
} from "../lib/invoice/state";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

function mapError(error: unknown, path: string): never {
  if (error instanceof InvoiceStateError) fail(path, "status");
  if (error instanceof InvoiceValidationError) fail(path, "validasi");
  if (error instanceof InvoiceForbiddenError || error instanceof InvoiceNotFoundError) {
    fail(path, "akses");
  }
  fail(path, "gagal");
}

export async function selectPaymentMethodAction(
  formData: FormData,
): Promise<void> {
  const auth = await requireUser();
  const invoiceId = field(formData, "invoice_id");
  const method = field(formData, "method") as PaymentMethod;
  const path = `/akun/tagihan/${invoiceId}`;

  if (!invoiceId) {
    redirect("/akun");
  }

  try {
    await selectPaymentMethod(invoiceId, method, {
      userId: auth.user.id,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?method=1`);
}

export async function markCashPaidAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation();
  const invoiceId = field(formData, "invoice_id");
  const path = field(formData, "redirect_to") || `/org`;

  if (!invoiceId) {
    redirect(path);
  }

  try {
    await markCashPaid(invoiceId, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?cash=paid`);
}

export async function markCashRejectedAction(
  formData: FormData,
): Promise<void> {
  const context = await requireOrganizerMutation();
  const invoiceId = field(formData, "invoice_id");
  const reason = field(formData, "reason");
  const path = field(formData, "redirect_to") || `/org`;

  if (!invoiceId) {
    redirect(path);
  }

  try {
    await markCashRejected(invoiceId, reason, {
      actorUserId: context.user.id,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?cash=rejected`);
}