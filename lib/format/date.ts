const TIME_ZONE = "Asia/Jakarta";

function parse(value: string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format tanggal panjang bahasa Indonesia, mis. "17 Agustus 2026".
 * Mengembalikan `fallback` untuk nilai kosong dan nilai asli bila tidak valid.
 */
export function formatTanggalID(
  value: string | null | undefined,
  fallback = "Tanggal menyusul",
): string {
  if (!value) return fallback;
  const parsed = parse(value);
  if (!parsed) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeZone: TIME_ZONE,
  }).format(parsed);
}

/**
 * Format tanggal + waktu bahasa Indonesia, mis. "17 Agustus 2026 pukul 17.30".
 * Mengembalikan `fallback` untuk nilai kosong dan nilai asli bila tidak valid.
 */
export function formatWaktuID(
  value: string | null | undefined,
  fallback = "-",
): string {
  if (!value) return fallback;
  const parsed = parse(value);
  if (!parsed) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: TIME_ZONE,
  }).format(parsed);
}
