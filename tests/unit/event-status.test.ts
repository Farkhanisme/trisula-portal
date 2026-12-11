import { expect, test } from "bun:test";
import { eventStatusLabel, eventStatusTone } from "../../lib/format/event-status";

test("label status event publik", () => {
  expect(eventStatusLabel("published")).toBe("Pendaftaran dibuka");
  expect(eventStatusLabel("registration_closed")).toBe("Pendaftaran ditutup");
  expect(eventStatusLabel("finished")).toBe("Event selesai");
  expect(eventStatusLabel("lain")).toBe("lain");
});

test("tone status event", () => {
  expect(eventStatusTone("published")).toBe("success");
  expect(eventStatusTone("registration_closed")).toBe("warning");
  expect(eventStatusTone("finished")).toBe("neutral");
  expect(eventStatusTone("lain")).toBe("neutral");
});
