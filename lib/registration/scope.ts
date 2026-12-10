export type RegistrationScope = "open" | "single_entry";

export function parseRegistrationScope(
  value: unknown,
): RegistrationScope | null {
  return value === "open" || value === "single_entry" ? value : null;
}

export function registrationScopeLabel(value: unknown): string {
  return (parseRegistrationScope(value) ?? "open") === "single_entry"
    ? "Hanya satu entri per atlet"
    : "Bebas lintas kategori";
}
