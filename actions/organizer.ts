"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";
import {
  LogoMimeError,
  LogoTooLargeError,
  ProfileOwnerRequiredError,
  updateOrganizerProfile,
  uploadOrganizerLogo,
} from "../lib/organizer-profile";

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

export async function updateOrganizerProfileAction(
  formData: FormData,
): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/profil");
  if (context.membership?.role !== "owner") {
    redirect("/org/profil?error=owner");
  }

  try {
    await updateOrganizerProfile({
      organizerId: context.organizerId,
      actorUserId: context.user.id,
      name: field(formData, "name"),
      description: field(formData, "description"),
      contactName: field(formData, "contact_name"),
      contactPhone: field(formData, "contact_phone"),
      contactEmail: field(formData, "contact_email"),
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof ProfileOwnerRequiredError) {
      redirect("/org/profil?error=owner");
    }
    redirect("/org/profil?error=gagal");
  }

  revalidatePath("/org/profil");
  redirect("/org/profil?updated=1");
}

export async function uploadOrganizerLogoAction(
  formData: FormData,
): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/profil");
  if (context.membership?.role !== "owner") {
    redirect("/org/profil?error=owner");
  }

  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) {
    redirect("/org/profil?error=file");
  }

  try {
    await uploadOrganizerLogo({
      organizerId: context.organizerId,
      actorUserId: context.user.id,
      bytes: new Uint8Array(await file.arrayBuffer()),
      filename: file.name,
      mime: file.type,
      ip: await requestIp(),
    });
  } catch (error) {
    if (error instanceof LogoTooLargeError) {
      redirect("/org/profil?error=ukuran");
    }
    if (error instanceof LogoMimeError) {
      redirect("/org/profil?error=mime");
    }
    redirect("/org/profil?error=gagal");
  }

  revalidatePath("/org/profil");
  redirect("/org/profil?logo=1");
}