import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, type Db } from "./db/client";
import {
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
  organizers,
} from "./db/schema";

const PUBLIC_EVENT_STATUSES = ["published", "registration_closed", "finished"];

export type PublicEventRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  venue: string | null;
  city: string | null;
  eventDate: string | null;
  eventEndDate: string | null;
  registrationOpenAt: string | null;
  registrationCloseAt: string | null;
  status: string;
  logoFileId: string | null;
  posterFileId: string | null;
  feePerEntry: number;
  seniMode: string;
  registrationScope: string;
  recommendationLetterRequired: number;
  organizerName: string;
  organizerSlug: string;
};

export type QuotaRow = {
  ageCategory: string;
  discipline: "tanding" | "seni";
  name: string;
  jenkel: string;
  kategoriSeni: string | null;
  weightMin: number | null;
  weightMax: number | null;
  quota: number | null;
  used: number;
  remaining: number | null;
};

export async function listPublicEvents(
  db: Db = getDb(),
  limit?: number,
): Promise<PublicEventRow[]> {
  const query = db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      description: events.description,
      venue: events.venue,
      city: events.city,
      eventDate: events.event_date,
      eventEndDate: events.event_end_date,
      registrationOpenAt: events.registration_open_at,
      registrationCloseAt: events.registration_close_at,
      status: events.status,
      logoFileId: events.logo_file_id,
      posterFileId: events.poster_file_id,
      feePerEntry: events.fee_per_entry,
      seniMode: events.seni_mode,
      registrationScope: events.registration_scope,
      recommendationLetterRequired: events.recommendation_letter_required,
      organizerName: organizers.name,
      organizerSlug: organizers.slug,
    })
    .from(events)
    .innerJoin(organizers, eq(events.organizer_id, organizers.id))
    .where(
      and(
        eq(organizers.status, "approved"),
        inArray(events.status, PUBLIC_EVENT_STATUSES),
      ),
    )
    .orderBy(asc(events.event_date));

  const rows = await query;
  return limit ? rows.slice(0, limit) : rows;
}

export async function getPublicEventBySlug(
  slug: string,
  db: Db = getDb(),
): Promise<PublicEventRow | null> {
  const [row] = await db
    .select({
      id: events.id,
      slug: events.slug,
      name: events.name,
      description: events.description,
      venue: events.venue,
      city: events.city,
      eventDate: events.event_date,
      eventEndDate: events.event_end_date,
      registrationOpenAt: events.registration_open_at,
      registrationCloseAt: events.registration_close_at,
      status: events.status,
      logoFileId: events.logo_file_id,
      posterFileId: events.poster_file_id,
      feePerEntry: events.fee_per_entry,
      seniMode: events.seni_mode,
      registrationScope: events.registration_scope,
      recommendationLetterRequired: events.recommendation_letter_required,
      organizerName: organizers.name,
      organizerSlug: organizers.slug,
    })
    .from(events)
    .innerJoin(organizers, eq(events.organizer_id, organizers.id))
    .where(and(eq(events.slug, slug), eq(organizers.status, "approved")))
    .limit(1);

  if (!row || !PUBLIC_EVENT_STATUSES.includes(row.status)) {
    return null;
  }

  return row;
}

export async function getPublicQuota(
  eventId: string,
  db: Db = getDb(),
): Promise<{ tanding: QuotaRow[]; seni: QuotaRow[] }> {
  const tanding = await db
    .select({
      ageCategory: event_age_categories.name,
      name: event_tanding_classes.name,
      jenkel: event_tanding_classes.jenkel,
      weightMin: event_tanding_classes.weight_min,
      weightMax: event_tanding_classes.weight_max,
      quota: event_tanding_classes.quota,
      used: event_tanding_classes.used_count,
    })
    .from(event_tanding_classes)
    .innerJoin(
      event_age_categories,
      eq(event_tanding_classes.age_category_id, event_age_categories.id),
    )
    .where(eq(event_tanding_classes.event_id, eventId))
    .orderBy(
      asc(event_age_categories.order_index),
      asc(event_tanding_classes.name),
    );

  const seni = await db
    .select({
      ageCategory: event_age_categories.name,
      name: event_seni_categories.name,
      jenkel: event_seni_categories.jenkel,
      kategoriSeni: event_seni_categories.kategori_seni,
      quota: event_seni_categories.quota,
      used: event_seni_categories.used_count,
    })
    .from(event_seni_categories)
    .innerJoin(
      event_age_categories,
      eq(event_seni_categories.age_category_id, event_age_categories.id),
    )
    .where(eq(event_seni_categories.event_id, eventId))
    .orderBy(
      asc(event_age_categories.order_index),
      asc(event_seni_categories.name),
    );

  const remaining = (quota: number | null, used: number) =>
    quota == null ? null : Math.max(quota - used, 0);

  return {
    tanding: tanding.map((row) => ({
      ...row,
      discipline: "tanding" as const,
      kategoriSeni: null,
      remaining: remaining(row.quota, row.used),
    })),
    seni: seni.map((row) => ({
      ...row,
      discipline: "seni" as const,
      weightMin: null,
      weightMax: null,
      remaining: remaining(row.quota, row.used),
    })),
  };
}