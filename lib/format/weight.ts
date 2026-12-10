/**
 * Format a tanding weight range for display. Both bounds are required because
 * the schema stores them as a pair; a one-sided range is treated as absent.
 */
export function formatClassWeight(
  weightMin?: number | null,
  weightMax?: number | null,
): string | null {
  if (weightMin == null || weightMax == null) return null;
  return `${weightMin}–${weightMax} Kg`;
}
