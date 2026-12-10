"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";
import { assertOrganizerApproved } from "../lib/validation/organizer";
import { parseRegistrationScope } from "../lib/registration/scope";
import {
  EventForbiddenError,
  EventLogoError,
  EventNotFoundError,
  EventPublishError,
  EventSlugTakenError,
  EventTransitionError,
  archiveEvent,
  closeRegistration,
  createEvent,
  finishEvent,
  publishEvent,
  updateEvent,
} from "../lib/validation/event";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optional(formData: FormData, key: string): string | null {
  const value = field(formData, key);
  return value || null;
}

function integer(formData: FormData, key: string): number {
  const value = Number.parseInt(field(formData, key), 10);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function optionalBoolean(formData: FormData, key: string): boolean | undefined {
  if (!formData.has(key)) return undefined;
  return field(formData, key) === "1";
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

function mapError(error: unknown, path: string): never {
  if (error instanceof EventSlugTakenError) {
    fail(path, "slug");
  }
  if (error instanceof EventTransitionError) {
    fail(path, "transisi");
  }
  if (error instanceof EventPublishError) {
    fail(path, "publish");
  }
  if (error instanceof EventLogoError) {
    fail(path, "logo_mime");
  }
  if (error instanceof EventForbiddenError || error instanceof EventNotFoundError) {
    fail(path, "akses");
  }
  fail(path, "gagal");
}

export async function createEventAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event/baru");
  try {
    await assertOrganizerApproved(context.organizerId);
  } catch {
    fail("/org/event/baru", "pending");
  }

  const name = field(formData, "name");
  if (!name) {
    fail("/org/event/baru", "validasi");
  }

  let created: { eventId: string; slug: string };
  try {
    created = await createEvent({
      organizerId: context.organizerId,
      actorUserId: context.user.id,
      name,
      slug: optional(formData, "slug") ?? undefined,
      description: optional(formData, "description"),
      venue: optional(formData, "venue"),
      city: optional(formData, "city"),
      eventDate: optional(formData, "event_date"),
      eventEndDate: optional(formData, "event_end_date"),
      registrationOpenAt: optional(formData, "registration_open_at"),
      registrationCloseAt: optional(formData, "registration_close_at"),
      contactName: optional(formData, "contact_name"),
      contactPhone: optional(formData, "contact_phone"),
      rulesText: optional(formData, "rules_text"),
      feePerEntry: integer(formData, "fee_per_entry"),
      recommendationLetterRequired: optionalBoolean(
        formData,
        "recommendation_letter_required",
      ),
      registrationScope:
        parseRegistrationScope(field(formData, "registration_scope")) ?? "open",
    });
  } catch (error) {
    mapError(error, "/org/event/baru");
  }

  revalidatePath("/org/event");
  redirect(`/org/event/${created.eventId}`);
}

export async function updateEventAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event");
  const eventId = field(formData, "event_id");
  const path = `/org/event/${eventId}`;

  if (!eventId) {
    redirect("/org/event");
  }

  try {
    await updateEvent(eventId, {
      actorUserId: context.user.id,
      name: field(formData, "name"),
      slug: field(formData, "slug"),
      description: optional(formData, "description"),
      venue: optional(formData, "venue"),
      city: optional(formData, "city"),
      eventDate: optional(formData, "event_date"),
      eventEndDate: optional(formData, "event_end_date"),
      registrationOpenAt: optional(formData, "registration_open_at"),
      registrationCloseAt: optional(formData, "registration_close_at"),
      contactName: optional(formData, "contact_name"),
      contactPhone: optional(formData, "contact_phone"),
      rulesText: optional(formData, "rules_text"),
      feePerEntry: integer(formData, "fee_per_entry"),
      recommendationLetterRequired: optionalBoolean(
        formData,
        "recommendation_letter_required",
      ),
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  revalidatePath("/org/event");
  redirect(`${path}?updated=1`);
}

export async function publishEventAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event");
  const eventId = field(formData, "event_id");

  if (!eventId) {
    redirect("/org/event");
  }

  try {
    await publishEvent(eventId, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, `/org/event/${eventId}`);
  }

  revalidatePath("/org/event");
  redirect(`/org/event/${eventId}?published=1`);
}

export async function closeRegistrationAction(
  formData: FormData,
): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event");
  const eventId = field(formData, "event_id");

  if (!eventId) {
    redirect("/org/event");
  }

  try {
    await closeRegistration(eventId, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, `/org/event/${eventId}`);
  }

  revalidatePath("/org/event");
  redirect(`/org/event/${eventId}?closed=1`);
}

export async function finishEventAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event");
  const eventId = field(formData, "event_id");

  if (!eventId) {
    redirect("/org/event");
  }

  try {
    await finishEvent(eventId, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, `/org/event/${eventId}`);
  }

  revalidatePath("/org/event");
  redirect(`/org/event/${eventId}?finished=1`);
}

export async function archiveEventAction(formData: FormData): Promise<void> {
  const context = await requireOrganizerMutation(undefined, "/org/event");
  const eventId = field(formData, "event_id");

  if (!eventId) {
    redirect("/org/event");
  }

  try {
    await archiveEvent(eventId, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, `/org/event/${eventId}`);
  }

  revalidatePath("/org/event");
  redirect(`/org/event/${eventId}?archived=1`);
}