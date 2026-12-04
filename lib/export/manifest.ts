import { createHash } from "node:crypto";

export const SCHEMA_VERSION = 1;
export const PORTAL_NAME = "trisula-portal";
export const PORTAL_VERSION = "1.2.0";

export type ExportCounts = {
  age_categories: number;
  tanding_classes: number;
  seni_categories: number;
  tanding_rows: number;
  seni_rows: number;
};

export type ManifestFile = {
  path: string;
  sha256: string;
  bytes: number;
};

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function buildManifest(input: {
  event: {
    id: string;
    organizerId: string;
    slug: string;
    name: string;
    organizerName: string;
  };
  exportVersion: number;
  exportedAt: string;
  counts: ExportCounts;
  files: Array<{ path: string; bytes: Uint8Array }>;
}): { manifest: Uint8Array; files: ManifestFile[] } {
  const files: ManifestFile[] = input.files.map((file) => ({
    path: file.path,
    sha256: sha256Hex(file.bytes),
    bytes: file.bytes.byteLength,
  }));

  const manifest = {
    schema_version: SCHEMA_VERSION,
    portal: PORTAL_NAME,
    portal_version: PORTAL_VERSION,
    export_version: input.exportVersion,
    exported_at: input.exportedAt,
    event: {
      portal_event_id: input.event.id,
      portal_organizer_id: input.event.organizerId,
      slug: input.event.slug,
      name: input.event.name,
      organizer_name: input.event.organizerName,
    },
    counts: input.counts,
    files,
  };

  return {
    manifest: new Uint8Array(
      Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, "utf8"),
    ),
    files,
  };
}