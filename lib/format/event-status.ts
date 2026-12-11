export type EventStatusTone = "success" | "warning" | "neutral";

export function eventStatusLabel(status: string): string {
  switch (status) {
    case "published":
      return "Pendaftaran dibuka";
    case "registration_closed":
      return "Pendaftaran ditutup";
    case "finished":
      return "Event selesai";
    default:
      return status;
  }
}

export function eventStatusTone(status: string): EventStatusTone {
  switch (status) {
    case "published":
      return "success";
    case "registration_closed":
      return "warning";
    default:
      return "neutral";
  }
}
