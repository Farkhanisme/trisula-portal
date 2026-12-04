"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";
import {
  StaffOwnerRequiredError,
  UsernameTakenError,
  createStaff,
  removeStaff,
  resetStaffPassword,
} from "../lib/staff";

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

export async function createStaffAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/staf");
  if (context.membership?.role !== "owner") {
    redirect("/org/staf?error=owner");
  }

  const username = field(formData, "username").toLowerCase();
  const displayName = field(formData, "display_name");
  const password = String(formData.get("password") ?? "");

  if (!username || !displayName || password.length < 8) {
    redirect("/org/staf?error=validasi");
  }

  try {
    await createStaff({
      organizerId: context.organizerId,
      actorUserId: context.user.id,
      username,
      displayName,
      password,
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof UsernameTakenError) {
      redirect("/org/staf?error=username");
    }
    if (error instanceof StaffOwnerRequiredError) {
      redirect("/org/staf?error=owner");
    }
    redirect("/org/staf?error=gagal");
  }

  revalidatePath("/org/staf");
  redirect("/org/staf?created=1");
}

export type ResetStaffPasswordState = {
  temporaryPassword?: string;
  error?: string;
} | null;

export async function resetStaffPasswordAction(
  _previous: ResetStaffPasswordState,
  formData: FormData,
): Promise<ResetStaffPasswordState> {
  const context = await requireOrganizerMutation(undefined, "/org/staf");
  if (context.membership?.role !== "owner") {
    return { error: "Hanya owner yang boleh mereset password staf." };
  }

  const userId = field(formData, "user_id");
  if (!userId) {
    return { error: "Staf tidak valid." };
  }

  try {
    const result = await resetStaffPassword(userId, {
      actorUserId: context.user.id,
      ip: await requestIp(),
    });
    revalidatePath("/org/staf");
    return result;
  } catch {
    return { error: "Gagal mereset password staf." };
  }
}

export async function removeStaffAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/staf");
  if (context.membership?.role !== "owner") {
    redirect("/org/staf?error=owner");
  }

  const userId = field(formData, "user_id");
  if (!userId) {
    redirect("/org/staf");
  }

  try {
    await removeStaff(userId, {
      actorUserId: context.user.id,
      ip: await requestIp(),
    });
  } catch {
    redirect("/org/staf?error=gagal");
  }

  revalidatePath("/org/staf");
  redirect("/org/staf?removed=1");
}
