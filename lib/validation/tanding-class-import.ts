export type ParsedTandingClass = {
  key: string;
  name: string;
  weightMin: number;
  weightMax: number;
  occurrences: number;
  problem: string | null;
};

// Case-insensitive keywords keep all-caps PDF exports working, while the
// letter lookbehind stops stray words such as "Tanding (24-26 Kg)" from being
// read as a class. The closing parenthesis is optional because PDF columns are
// often clipped.
const CLASS_PATTERN =
  /(?<![A-Za-z])((?:under\s+)?(?:kelas\s+)?[A-Za-z])\s*\(\s*(\d{1,3})\s*-\s*(\d{1,3})\s*kg\.?\s*\)?/gi;

const INVALID_RANGE = "Berat minimum harus lebih kecil dari maksimum";

function normalizeLabel(label: string): string {
  return label.replace(/\s+/g, " ").trim();
}

/**
 * Extract weight classes from a messy PDF/Word/Excel paste. Duplicate columns
 * collapse into one row keyed by class letter and weight range; the longest
 * label wins because truncated right-hand columns lose their "Kelas" prefix.
 */
export function parseTandingClassText(text: string): ParsedTandingClass[] {
  const normalized = text.replace(/\u00a0/g, " ").replace(/[–—−]/g, "-");
  const rows = new Map<string, ParsedTandingClass>();

  for (const match of normalized.matchAll(CLASS_PATTERN)) {
    const label = normalizeLabel(match[1]);
    const weightMin = Number.parseInt(match[2], 10);
    const weightMax = Number.parseInt(match[3], 10);
    const letter = label.slice(-1).toUpperCase();
    const key = `${letter}:${weightMin}:${weightMax}`;
    const existing = rows.get(key);

    if (existing) {
      existing.occurrences += 1;
      if (label.length > existing.name.length) existing.name = label;
      continue;
    }

    rows.set(key, {
      key,
      name: label,
      weightMin,
      weightMax,
      occurrences: 1,
      problem: weightMin < weightMax ? null : INVALID_RANGE,
    });
  }

  return [...rows.values()];
}
