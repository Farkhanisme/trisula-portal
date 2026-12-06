const FALLBACK_SITE_URL = "http://localhost:3000";

/**
 * Resolve the base URL used for metadata (e.g. absolute `og:image`).
 *
 * `NEXT_PUBLIC_SITE_URL` is user-controlled configuration. Guard against
 * empty strings and malformed values (e.g. a missing scheme colon) so a bad
 * env value cannot crash every route at module load.
 */
export function resolveMetadataBase(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (raw) {
    try {
      return new URL(raw);
    } catch {
      // fall through to the local fallback
    }
  }

  return new URL(FALLBACK_SITE_URL);
}