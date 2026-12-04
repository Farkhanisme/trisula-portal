"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "../lib/auth/guards";
import {
  approveOrganizer,
  reactivateOrganizer,
  resetUserPassword,
  suspendOrganizer,
} from "../lib/organizer-admin";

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

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function revalidateOrganizer(organizerId?: string): void {
  revalidatePath("/platform");
  revalidatePath("/platform/penyelenggara");
  if (organizerId) {
    revalidatePath(`/platform/penyelenggara/${organizerId}`);
  }
}

export async function approveOrganizerAction(
  formData: FormData,
): Promise<void> {
  const auth = await requirePlatformAdmin();
  const organizerId = field(formData, "organizer_id");
  if (!organizerId) {
    redirect("/platform/penyelenggara");
  }

  await approveOrganizer(organizerId, {
    actorUserId: auth.user.id,
    ip: await requestIp(),
  });

  revalidateOrganizer(organizerId);
  redirect(`/platform/penyelenggara/${organizerId}`);
}

export async function suspendOrganizerAction(
  formData: FormData,
): Promise<void> {
  const auth = await requirePlatformAdmin();
  const organizerId = field(formData, "organizer_id");
  const reason = field(formData, "reason");

  if (!organizerId) {
    redirect("/platform/penyelenggara");
  }
  if (!reason) {
    redirect(`/platform/penyelenggara/${organizerId}?error=alasan`);
  }

  await suspendOrganizer(organizerId, reason, {
    actorUserId: auth.user.id,
    ip: await requestIp(),
  });

  revalidateOrganizer(organizerId);
  redirect(`/platform/penyelenggara/${organizerId}`);
}

export async function reactivateOrganizerAction(
  formData: FormData,
): Promise<void> {
  const auth = await requirePlatformAdmin();
  const organizerId = field(formData, "organizer_id");
  if (!organizerId) {
    redirect("/platform/penyelenggara");
  }

  await reactivateOrganizer(organizerId, {
    actorUserId: auth.user.id,
    ip: await requestIp(),
  });

  revalidateOrganizer(organizerId);
  redirect(`/platform/penyelenggara/${organizerId}`);
}

export type ResetPasswordState = {
  temporaryPassword?: string;
  error?: string;
} | null;

export async function resetUserPasswordAction(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const auth = await requirePlatformAdmin();
  const userId = field(formData, "user_id");

  if (!userId) {
    return { error: "Pengguna tidak valid." };
  }

  try {
    const result = await resetUserPassword(userId, {
      actorUserId: auth.user.id,
      ip: await requestIp(),
    });

    revalidatePath("/platform/penyelenggara");
    return result;
  } catch {
    return { error: "Gagal mereset password pengguna." };
  }
}
