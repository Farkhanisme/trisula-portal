import type { BatchItem } from "drizzle-orm/batch";
import JSZip from "jszip";
import sharp from "sharp";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { ulid } from "ulid";
import { getDb, type Db } from "../db/client";
import {
  audit_logs,
  event_age_categories,
  event_exports,
  event_seni_categories,
  event_tanding_classes,
  events,
  files,
  invoices,
  organizers,
  registration_entries,
  registration_entry_members,
  registrations,
  submissions,
} from "../db/schema";
import type { FileRow } from "../files";
import { parseRegistrationScope } from "../registration/scope";
import { downloadFromTelegram } from "../telegram";
import { buildManifest, sha256Hex, type ExportCounts } from "./manifest";
import { formatExportTtl } from "./ttl";
import { assertValidExportRows, KELAS_SEKOLAH_RANGES } from "./validate";
import {
  buildSeniXlsx,
  buildTandingXlsx,
  type SeniRow,
  type TandingRow,
} from "./xlsx";

export const MAX_PACKAGE_BYTES = 4 * 1024 * 1024;
export const MAX_LOGO_BYTES = 512 * 1024;

export class ExportTooLargeError extends Error {
  constructor(
    message = "Paket melebihi 4 MB. Kecilkan logo atau hubungi panitia.",
  ) {
    super(message);
    this.name = "ExportTooLargeError";
  }
}

export function assertPackageSize(bytes: Uint8Array): void {
  if (bytes.byteLength > MAX_PACKAGE_BYTES) {
    throw new ExportTooLargeError();
  }
}

export class ExportNotFoundError extends Error {
  constructor(message = "Event tidak ditemukan") {
    super(message);
    this.name = "ExportNotFoundError";
  }
}

export type BuildExportResult = {
  zip: Uint8Array;
  version: number;
  counts: ExportCounts;
  fileName: string;
  sha256: string;
  exportedAt: string;
};

type BuildOptions = {
  db?: Db;
  now?: Date;
  downloadLogo?: (file: FileRow) => Promise<Uint8Array>;
  compressLogo?: (
    bytes: Uint8Array,
    mime: string,
  ) => Promise<{ bytes: Uint8Array; ext: string }>;
  /** Test-only seam to force the packaged ZIP above the size limit. */
  extraFiles?: Array<{ path: string; bytes: Uint8Array }>;
};

function extensionFor(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

async function defaultCompressLogo(
  bytes: Uint8Array,
  mime: string,
): Promise<{ bytes: Uint8Array; ext: string }> {
  if (bytes.byteLength <= MAX_LOGO_BYTES) {
    return { bytes, ext: extensionFor(mime) };
  }

  for (const quality of [82, 72, 62, 52, 42, 32]) {
    for (const size of [512, 384, 256]) {
      const out = await sharp(bytes)
        .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality })
        .toBuffer();
      if (out.byteLength <= MAX_LOGO_BYTES) {
        return { bytes: new Uint8Array(out), ext: "jpg" };
      }
    }
  }

  const out = await sharp(bytes)
    .resize({ width: 128, height: 128, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 30 })
    .toBuffer();
  return { bytes: new Uint8Array(out), ext: "jpg" };
}

function yyyymmdd(date: Date): string {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

function uniqueRegistrationIds(rows: Array<{ id: string }>): string[] {
  return [...new Set(rows.map((row) => row.id))];
}

export async function buildExportPackage(
  eventId: string,
  actorId: string,
  options: BuildOptions = {},
): Promise<BuildExportResult> {
  const db = options.db ?? getDb();
  const now = options.now ?? new Date();
  const exportedAt = now.toISOString();

  const [eventRow] = await db
    .select({ event: events, organizerName: organizers.name })
    .from(events)
    .innerJoin(organizers, eq(events.organizer_id, organizers.id))
    .where(eq(events.id, eventId))
    .limit(1);

  if (!eventRow) {
    throw new ExportNotFoundError();
  }

  const event = eventRow.event;

  const [ageCategories, tandingClasses, seniCategories] = await Promise.all([
    db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, eventId))
      .orderBy(asc(event_age_categories.order_index)),
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, eventId)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, eventId)),
  ]);

  const ageName = new Map(ageCategories.map((row) => [row.id, row.name]));
  const seniById = new Map(seniCategories.map((row) => [row.id, row]));

  const registrationRows = await db
    .select({
      registration: registrations,
      teamName: submissions.team_name,
    })
    .from(registrations)
    .innerJoin(
      submissions,
      eq(registrations.submission_id, submissions.id),
    )
    .innerJoin(
      invoices,
      eq(invoices.submission_id, registrations.submission_id),
    )
    .where(
      and(
        eq(registrations.event_id, eventId),
        eq(registrations.status, "verified"),
        eq(invoices.status, "paid"),
      ),
    );

  const registrationIds = uniqueRegistrationIds(
    registrationRows.map((row) => row.registration),
  );

  const entryRows =
    registrationIds.length === 0
      ? []
      : await db
          .select()
          .from(registration_entries)
          .where(
            inArray(registration_entries.registration_id, registrationIds),
          )
          .orderBy(asc(registration_entries.created_at));

  const entryIds = entryRows.map((entry) => entry.id);
  const memberRows =
    entryIds.length === 0
      ? []
      : await db
          .select()
          .from(registration_entry_members)
          .where(inArray(registration_entry_members.entry_id, entryIds))
          .orderBy(asc(registration_entry_members.position));

  const membersByEntry = new Map<
    string,
    Array<typeof registration_entry_members.$inferSelect>
  >();
  for (const member of memberRows) {
    const list = membersByEntry.get(member.entry_id) ?? [];
    list.push(member);
    membersByEntry.set(member.entry_id, list);
  }

  const registrationById = new Map(
    registrationRows.map((row) => [
      row.registration.id,
      { registration: row.registration, teamName: row.teamName },
    ]),
  );

  const normalizeSpaces = (value: unknown) =>
    String(value ?? "").trim().replace(/\s+/g, " ");
  const nameKey = (value: unknown) => normalizeSpaces(value).toLowerCase();

  const tandingRows: TandingRow[] = [];
  const seniRows: SeniRow[] = [];

  for (const entry of entryRows) {
    const registrationEntry = registrationById.get(entry.registration_id);
    if (!registrationEntry) continue;
    const { registration, teamName: submissionTeamName } = registrationEntry;

    const base = {
      jenkel: registration.snapshot_jenkel,
      k_usia: entry.snapshot_age_category,
      kontingen: registration.snapshot_kontingen ?? "",
      sekolah: registration.snapshot_sekolah ?? "",
      ttl: formatExportTtl(
        registration.snapshot_ttl,
        registration.snapshot_tanggal_lahir,
      ),
      pelatih: registration.snapshot_pelatih ?? "",
      no_pelatih: registration.snapshot_no_pelatih ?? "",
    };

    if (entry.discipline === "tanding") {
      const range = KELAS_SEKOLAH_RANGES[nameKey(entry.snapshot_age_category)];
      tandingRows.push({
        ...base,
        nama_atlet: registration.snapshot_nama,
        kelas: entry.snapshot_category_name,
        nik: registration.snapshot_nik,
        kelas_sekolah: range
          ? (registration.snapshot_kelas_sekolah ?? null)
          : null,
      });
      continue;
    }

    const category = entry.seni_category_id
      ? seniById.get(entry.seni_category_id)
      : undefined;
    const members = membersByEntry.get(entry.id) ?? [];
    const teamSize = category?.team_size ?? members.length;

    if (teamSize > 1) {
      const teamName = normalizeSpaces(submissionTeamName);
      seniRows.push({
        ...base,
        nama_atlet: teamName,
        nik: "",
        kategori_seni: category?.kategori_seni ?? entry.snapshot_category_name,
        nama_tim: teamName,
        members: members.map((member) => ({
          nama: member.snapshot_nama,
          nik: member.snapshot_nik,
        })),
      });
    } else {
      seniRows.push({
        ...base,
        nama_atlet: registration.snapshot_nama,
        nik: registration.snapshot_nik,
        kategori_seni: category?.kategori_seni ?? entry.snapshot_category_name,
        nama_tim: "",
        members: [],
      });
    }
  }

  assertValidExportRows({
    event,
    tandingRows,
    seniRows,
    seniMode: event.seni_mode,
  });

  const [tandingXlsx, seniXlsx] = await Promise.all([
    buildTandingXlsx(tandingRows),
    buildSeniXlsx(seniRows),
  ]);

  const logoFile = event.logo_file_id
    ? (
        await db
          .select()
          .from(files)
          .where(eq(files.id, event.logo_file_id))
          .limit(1)
      )[0]
    : undefined;

  let logoBytes: Uint8Array | null = null;
  let logoName: string | null = null;

  if (logoFile) {
    const raw = options.downloadLogo
      ? await options.downloadLogo(logoFile)
      : await downloadFromTelegram(logoFile.telegram_file_id);
    const compressed = options.compressLogo
      ? await options.compressLogo(raw, logoFile.mime)
      : await defaultCompressLogo(raw, logoFile.mime);
    logoBytes = compressed.bytes;
    logoName = `logo.${compressed.ext}`;
  }

  const eventJson = new Uint8Array(
    Buffer.from(
      `${JSON.stringify(
        {
          name: event.name,
          eventname_suggestion: event.slug,
          description: event.description ?? "",
          location: event.venue ?? "",
          city: event.city ?? "",
          event_date: event.event_date ?? "",
          event_end_date: event.event_end_date ?? event.event_date ?? "",
          logo: logoName,
          contact_name: event.contact_name ?? "",
          contact_phone: event.contact_phone ?? "",
          kategori_pertandingan: "Tanding, Seni",
          timezone: event.timezone ?? "",
        },
        null,
        2,
      )}\n`,
      "utf8",
    ),
  );

  const configJson = new Uint8Array(
    Buffer.from(
      `${JSON.stringify(
        {
          seni_mode: event.seni_mode,
          registration_scope:
            parseRegistrationScope(event.registration_scope) ?? "open",
          age_categories: ageCategories.map((category) => ({
            key: category.id,
            name: category.name,
            order: category.order_index,
            pool_enabled: category.pool_enabled === 1,
          })),
          tanding_classes: tandingClasses.map((sportClass) => ({
            key: sportClass.id,
            age_category: ageName.get(sportClass.age_category_id) ?? "",
            jenkel: sportClass.jenkel,
            name: sportClass.name,
            weight_min: sportClass.weight_min,
            weight_max: sportClass.weight_max,
            active: sportClass.is_active === 1,
          })),
          seni_categories: seniCategories.map((category) => ({
            key: category.id,
            age_category: ageName.get(category.age_category_id) ?? "",
            jenkel: category.jenkel,
            name: category.name,
            kategori_seni: category.kategori_seni.toUpperCase(),
            team_size: category.team_size,
            active: category.is_active === 1,
          })),
        },
        null,
        2,
      )}\n`,
      "utf8",
    ),
  );

  const counts: ExportCounts = {
    age_categories: ageCategories.length,
    tanding_classes: tandingClasses.length,
    seni_categories: seniCategories.length,
    tanding_rows: tandingRows.length,
    seni_rows: seniRows.length,
  };

  const version = event.last_export_version + 1;
  const filesToPackage: Array<{ path: string; bytes: Uint8Array }> = [
    { path: "event.json", bytes: eventJson },
    { path: "config.json", bytes: configJson },
    { path: "atlet_tanding.xlsx", bytes: tandingXlsx },
    { path: "atlet_seni.xlsx", bytes: seniXlsx },
  ];
  if (logoBytes && logoName) {
    filesToPackage.push({ path: logoName, bytes: logoBytes });
  }
  for (const extra of options.extraFiles ?? []) {
    filesToPackage.push({ path: extra.path, bytes: extra.bytes });
  }

  const { manifest } = buildManifest({
    event: {
      id: event.id,
      organizerId: event.organizer_id,
      slug: event.slug,
      name: event.name,
      organizerName: eventRow.organizerName,
    },
    exportVersion: version,
    exportedAt,
    counts,
    files: filesToPackage,
  });

  const zip = new JSZip();
  zip.file("manifest.json", manifest);
  for (const file of filesToPackage) {
    zip.file(file.path, file.bytes);
  }

  const zipBytes = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  assertPackageSize(zipBytes);

  const fileName = `portal-${event.slug}-v${version}-${yyyymmdd(now)}.zip`;

  return {
    zip: zipBytes,
    version,
    counts,
    fileName,
    sha256: sha256Hex(zipBytes),
    exportedAt,
  };
}

export type RecordExportInput = {
  eventId: string;
  expectedVersion: number;
  version: number;
  fileName: string;
  counts: ExportCounts;
  sha256: string;
  actorId: string;
  now?: Date;
  db?: Db;
};

/**
 * Atomically persist an export: bump `last_export_version` only from the
 * expected version, insert the export row from the updated event, and audit.
 * Returns false when the optimistic check lost a race; the caller rebuilds.
 */
export async function recordExport(
  input: RecordExportInput,
): Promise<boolean> {
  const db = input.db ?? getDb();
  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  const exportId = ulid(now.getTime());

  const statements: BatchItem<"sqlite">[] = [
    db
      .update(events)
      .set({
        last_export_version: sql`${events.last_export_version} + 1`,
        updated_at: nowIso,
      })
      .where(
        and(
          eq(events.id, input.eventId),
          eq(events.last_export_version, input.expectedVersion),
        ),
      ),
    db.insert(event_exports).select(
      db
        .select({
          id: sql<string>`${exportId}`.as("exp_id"),
          event_id: sql<string>`${events.id}`.as("exp_event"),
          version: sql<number>`${events.last_export_version}`.as("exp_version"),
          file_name: sql<string>`${input.fileName}`.as("exp_file_name"),
          counts_json:
            sql<string>`${JSON.stringify(input.counts)}`.as("exp_counts"),
          sha256: sql<string>`${input.sha256}`.as("exp_sha"),
          generated_by: sql<string>`${input.actorId}`.as("exp_generated_by"),
          generated_at: sql<string>`${nowIso}`.as("exp_generated_at"),
        })
        .from(events)
        .where(
          and(
            eq(events.id, input.eventId),
            eq(events.last_export_version, input.version),
            sql`NOT EXISTS (SELECT 1 FROM event_exports WHERE event_id = ${input.eventId} AND version = ${input.version})`,
          ),
        ),
    ),
    db.insert(audit_logs).values({
      id: ulid(),
      actor_user_id: input.actorId,
      actor_role: "organizer",
      event_id: input.eventId,
      action: "export.create",
      target_type: "event_export",
      target_id: exportId,
      meta_json: JSON.stringify({
        version: input.version,
        file_name: input.fileName,
        counts: input.counts,
        sha256: input.sha256,
      }),
      created_at: nowIso,
    }),
  ];

  const results = (await db.batch(
    statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
  )) as Array<{ rowsAffected?: number }>;

  return (
    results[0]?.rowsAffected === 1 && results[1]?.rowsAffected === 1
  );
}
export async function buildAndRecordExport(
  eventId: string,
  actorId: string,
  db: Db = getDb(),
): Promise<BuildExportResult> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const built = await buildExportPackage(eventId, actorId, { db });
    const recorded = await recordExport({
      eventId,
      expectedVersion: built.version - 1,
      version: built.version,
      fileName: built.fileName,
      counts: built.counts,
      sha256: built.sha256,
      actorId,
      db,
    });

    if (recorded) {
      return built;
    }
  }

  throw new Error("Gagal mencatat ekspor setelah beberapa percobaan");
}
