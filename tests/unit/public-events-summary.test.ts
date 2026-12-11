import { expect, test } from "bun:test";
import {
  selectUpcomingEvents,
  summarizeEvents,
} from "../../lib/public-events-summary";

const base = { eventDate: "2026-08-17", organizerName: "Org A" };

test("menghitung event dibuka, penyelenggara unik, dan event berikutnya", () => {
  const events = [
    { ...base, status: "published" },
    { ...base, status: "registration_closed", organizerName: "Org B" },
    { ...base, status: "published", eventDate: "2026-09-01" },
  ];
  const summary = summarizeEvents(events, "2026-07-01");
  expect(summary.total).toBe(3);
  expect(summary.open).toBe(2);
  expect(summary.organizers).toBe(2);
  expect(summary.nextOpen?.eventDate).toBe("2026-08-17");
});

test("mengabaikan event tanpa tanggal untuk nextOpen", () => {
  const summary = summarizeEvents(
    [{ status: "published", eventDate: null, organizerName: "Org A" }],
    "2026-07-01",
  );
  expect(summary.nextOpen).toBeNull();
});

test("selectUpcomingEvents hanya mengambil event published bertanggal >= hari ini", () => {
  const events = [
    { status: "published", eventDate: "2026-01-01", organizerName: "Org A" },
    {
      status: "registration_closed",
      eventDate: "2027-01-01",
      organizerName: "Org A",
    },
    { status: "published", eventDate: "2027-02-01", organizerName: "Org A" },
  ];

  expect(selectUpcomingEvents(events, "2026-07-01")).toEqual([events[2]]);
});
