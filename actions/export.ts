"use server";

import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function downloadExportAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  if (!eventId) {
    redirect("/org/event");
  }

  await requireOrganizerMutation(eventId, `/org/event/${eventId}/ekspor`);
  redirect(`/api/events/${eventId}/export`);
}