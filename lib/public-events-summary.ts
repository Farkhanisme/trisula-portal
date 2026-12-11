export type EventSummary<T> = {
  total: number;
  open: number;
  organizers: number;
  nextOpen: T | null;
};

export function selectUpcomingEvents<
  T extends { status: string; eventDate: string | null },
>(events: T[], today = new Date().toISOString().slice(0, 10)): T[] {
  return events
    .filter(
      (event) =>
        event.status === "published" &&
        event.eventDate !== null &&
        event.eventDate >= today,
    )
    .sort((a, b) => (a.eventDate ?? "").localeCompare(b.eventDate ?? ""));
}

export function summarizeEvents<
  T extends { status: string; eventDate: string | null; organizerName: string },
>(events: T[], today = new Date().toISOString().slice(0, 10)): EventSummary<T> {
  const open = events.filter((event) => event.status === "published");
  const organizers = new Set(events.map((event) => event.organizerName)).size;
  const nextOpen = selectUpcomingEvents(events, today)[0] ?? null;

  return {
    total: events.length,
    open: open.length,
    organizers,
    nextOpen,
  };
}
