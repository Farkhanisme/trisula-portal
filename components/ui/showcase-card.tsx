import Link from "next/link";
import { formatTanggalID } from "@/lib/format/date";
import { eventStatusLabel, eventStatusTone } from "@/lib/format/event-status";
import { Badge } from "./badge";

export type ShowcaseEvent = {
  id: string;
  slug: string;
  name: string;
  organizerName: string;
  eventDate: string | null;
  venue: string | null;
  city: string | null;
  status: string;
  posterFileId: string | null;
};

export type ShowcaseCardProps = {
  event: ShowcaseEvent;
  featured?: boolean;
  className?: string;
};

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const initials = words.map((word) => word[0]).join("").toUpperCase();
  return initials || "TN";
}

export function ShowcaseCard({
  event,
  featured = false,
  className,
}: ShowcaseCardProps) {
  const location = [event.venue, event.city].filter(Boolean).join(", ");
  const statusBadge = (
    <Badge
      className="absolute left-3 top-3 border border-border/60 bg-surface/90 px-2.5 py-1 backdrop-blur-sm"
      tone={eventStatusTone(event.status)}
    >
      {eventStatusLabel(event.status)}
    </Badge>
  );

  return (
    <Link
      className={[
        "group flex h-full flex-col overflow-hidden border border-border bg-surface transition hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transform-none",
        featured ? "rounded-3xl" : "rounded-2xl",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-testid="showcase-card"
      href={`/event/${event.slug}`}
    >
      <div className="relative aspect-[4/5] max-h-60 overflow-hidden bg-surface-2 sm:max-h-none">
        {event.posterFileId ? (
          <>
            <img
              alt="Poster event"
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transform-none"
              loading="lazy"
              src={`/api/files/${event.posterFileId}`}
            />
            <div
              aria-hidden="true"
              className="poster-scrim absolute inset-x-0 bottom-0 h-1/3 opacity-70"
            />
          </>
        ) : (
          <div className="hero-mesh flex h-full w-full items-center justify-center bg-surface-2">
            <span className="font-display text-4xl font-semibold tracking-tight text-primary-text">
              {initialsOf(event.name)}
            </span>
          </div>
        )}
        {statusBadge}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-primary-text">
          {event.organizerName}
        </p>
        <h3 className="font-display text-lg font-semibold leading-snug text-foreground group-hover:text-primary-text">
          {event.name}
        </h3>
        <p className="text-sm text-muted">
          {formatTanggalID(event.eventDate)}
          {location ? ` · ${location}` : ""}
        </p>
        <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-sm font-semibold text-primary-text">
          Lihat detail
          <svg
            aria-hidden="true"
            className="h-4 w-4 transition group-hover:translate-x-0.5 motion-reduce:transform-none"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </div>
    </Link>
  );
}
