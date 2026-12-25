const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_LIKE =
  /(?:\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4}\b)/i;

/** Tanggal lahir ISO (YYYY-MM-DD) -> DD-MM-YYYY untuk kolom ekspor `ttl`. */
export function formatBirthDate(value: string | null | undefined): string {
  const raw = String(value ?? "").trim();
  const match = ISO_DATE.exec(raw);
  if (!match) return raw;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Gabungkan tempat lahir dan tanggal lahir ke satu kolom `ttl` ekspor.
 * Nilai lama yang kolom `ttl`-nya sudah memuat tanggal tidak digandakan.
 */
export function formatExportTtl(
  placeOfBirth: string | null | undefined,
  birthDate: string | null | undefined,
): string {
  const place = String(placeOfBirth ?? "").trim().replace(/\s+/g, " ");
  const date = formatBirthDate(birthDate);
  if (!place) return date;
  if (!date) return place;
  if (DATE_LIKE.test(place)) return place;
  return `${place}, ${date}`;
}
