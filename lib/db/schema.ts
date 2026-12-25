import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey(),
    username: text("username").notNull().unique(),
    password_hash: text("password_hash").notNull(),
    display_name: text("display_name").notNull(),
    contact_phone: text("contact_phone"),
    contact_email: text("contact_email"),
    is_platform_admin: integer("is_platform_admin").notNull().default(0),
    must_change_password: integer("must_change_password").notNull().default(0),
    status: text("status").notNull().default("active"),
    last_login_at: text("last_login_at"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [index("users_status_idx").on(table.status)],
);

export const organizers = sqliteTable(
  "organizers",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    contact_name: text("contact_name"),
    contact_phone: text("contact_phone"),
    contact_email: text("contact_email"),
    logo_file_id: text("logo_file_id"),
    status: text("status").notNull().default("pending"),
    suspended_reason: text("suspended_reason"),
    approved_by: text("approved_by").references(() => users.id),
    approved_at: text("approved_at"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [index("organizers_status_idx").on(table.status)],
);

export const organizer_members = sqliteTable(
  "organizer_members",
  {
    id: text("id").primaryKey(),
    organizer_id: text("organizer_id")
      .notNull()
      .references(() => organizers.id),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    role: text("role").notNull(),
    created_at: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("organizer_members_organizer_user_unique").on(
      table.organizer_id,
      table.user_id,
    ),
    uniqueIndex("organizer_members_user_unique").on(table.user_id),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    token_hash: text("token_hash").notNull().unique(),
    expires_at: text("expires_at").notNull(),
    created_at: text("created_at").notNull(),
    last_seen_at: text("last_seen_at").notNull(),
    ip: text("ip"),
    user_agent: text("user_agent"),
  },
  (table) => [
    index("sessions_user_idx").on(table.user_id),
    index("sessions_expires_idx").on(table.expires_at),
  ],
);

export const athlete_profiles = sqliteTable(
  "athlete_profiles",
  {
    id: text("id").primaryKey(),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    nik: text("nik").notNull(),
    nama: text("nama").notNull(),
    jenkel: text("jenkel").notNull(),
    ttl: text("ttl").notNull(),
    tanggal_lahir: text("tanggal_lahir"),
    no_kk: text("no_kk"),
    alamat: text("alamat"),
    sekolah: text("sekolah"),
    kelas_sekolah: integer("kelas_sekolah"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("athlete_profiles_user_nik_unique").on(
      table.user_id,
      table.nik,
    ),
  ],
);

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    organizer_id: text("organizer_id")
      .notNull()
      .references(() => organizers.id),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    description: text("description"),
    venue: text("venue"),
    city: text("city"),
    event_date: text("event_date"),
    event_end_date: text("event_end_date"),
    registration_open_at: text("registration_open_at"),
    registration_close_at: text("registration_close_at"),
    timezone: text("timezone").notNull().default("Asia/Jakarta"),
    status: text("status").notNull().default("draft"),
    logo_file_id: text("logo_file_id"),
    poster_file_id: text("poster_file_id"),
    contact_name: text("contact_name"),
    contact_phone: text("contact_phone"),
    rules_text: text("rules_text"),
    fee_per_entry: integer("fee_per_entry").notNull().default(0),
    invoice_seq: integer("invoice_seq").notNull().default(0),
    seni_mode: text("seni_mode").notNull().default("single"),
    registration_scope: text("registration_scope").notNull().default("open"),
    recommendation_letter_required: integer("recommendation_letter_required")
      .notNull()
      .default(0),
    config_frozen_at: text("config_frozen_at"),
    last_export_version: integer("last_export_version").notNull().default(0),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("events_organizer_idx").on(table.organizer_id),
    index("events_status_idx").on(table.status),
  ],
);

export const event_age_categories = sqliteTable(
  "event_age_categories",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    name: text("name").notNull(),
    order_index: integer("order_index").notNull().default(0),
    pool_enabled: integer("pool_enabled").notNull().default(0),
    is_active: integer("is_active").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("event_age_categories_event_idx").on(table.event_id),
  ],
);

export const event_tanding_classes = sqliteTable(
  "event_tanding_classes",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    age_category_id: text("age_category_id")
      .notNull()
      .references(() => event_age_categories.id),
    jenkel: text("jenkel").notNull(),
    name: text("name").notNull(),
    weight_min: integer("weight_min"),
    weight_max: integer("weight_max"),
    fee_override: integer("fee_override"),
    quota: integer("quota"),
    used_count: integer("used_count").notNull().default(0),
    is_active: integer("is_active").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("event_tanding_classes_event_idx").on(table.event_id),
  ],
);

export const event_seni_categories = sqliteTable(
  "event_seni_categories",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    age_category_id: text("age_category_id")
      .notNull()
      .references(() => event_age_categories.id),
    jenkel: text("jenkel").notNull(),
    name: text("name").notNull(),
    kategori_seni: text("kategori_seni").notNull(),
    team_size: integer("team_size").notNull().default(1),
    fee_override: integer("fee_override"),
    quota: integer("quota"),
    used_count: integer("used_count").notNull().default(0),
    is_active: integer("is_active").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("event_seni_categories_unique").on(
      table.event_id,
      table.age_category_id,
      table.jenkel,
      table.kategori_seni,
    ),
    index("event_seni_categories_event_idx").on(table.event_id),
  ],
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    user_id: text("user_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull().default("draft"),
    team_name: text("team_name"),
    kontingen: text("kontingen"),
    pelatih: text("pelatih"),
    no_pelatih: text("no_pelatih"),
    registrant_name: text("registrant_name"),
    registrant_username: text("registrant_username"),
    registrant_phone: text("registrant_phone"),
    recommendation_file_id: text("recommendation_file_id").references(
      () => files.id,
    ),
    submitted_at: text("submitted_at"),
    version: integer("version").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("submissions_event_idx").on(table.event_id),
    index("submissions_user_idx").on(table.user_id),
    index("submissions_status_idx").on(table.status),
  ],
);

export const registrations = sqliteTable(
  "registrations",
  {
    id: text("id").primaryKey(),
    submission_id: text("submission_id")
      .notNull()
      .references(() => submissions.id),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    athlete_profile_id: text("athlete_profile_id")
      .notNull()
      .references(() => athlete_profiles.id),
    snapshot_nama: text("snapshot_nama").notNull(),
    snapshot_nik: text("snapshot_nik").notNull(),
    snapshot_jenkel: text("snapshot_jenkel").notNull(),
    snapshot_ttl: text("snapshot_ttl"),
    snapshot_tanggal_lahir: text("snapshot_tanggal_lahir"),
    snapshot_no_kk: text("snapshot_no_kk"),
    snapshot_alamat: text("snapshot_alamat"),
    snapshot_sekolah: text("snapshot_sekolah"),
    snapshot_kelas_sekolah: integer("snapshot_kelas_sekolah"),
    snapshot_kontingen: text("snapshot_kontingen"),
    snapshot_pelatih: text("snapshot_pelatih"),
    snapshot_no_pelatih: text("snapshot_no_pelatih"),
    status: text("status").notNull().default("draft"),
    rejection_reason: text("rejection_reason"),
    verified_by: text("verified_by").references(() => users.id),
    verified_at: text("verified_at"),
    version: integer("version").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("registrations_submission_idx").on(table.submission_id),
    index("registrations_event_idx").on(table.event_id),
    index("registrations_status_idx").on(table.status),
  ],
);

export const registration_entries = sqliteTable(
  "registration_entries",
  {
    id: text("id").primaryKey(),
    registration_id: text("registration_id")
      .notNull()
      .references(() => registrations.id),
    discipline: text("discipline").notNull(),
    tanding_class_id: text("tanding_class_id").references(
      () => event_tanding_classes.id,
    ),
    seni_category_id: text("seni_category_id").references(
      () => event_seni_categories.id,
    ),
    snapshot_category_name: text("snapshot_category_name").notNull(),
    snapshot_age_category: text("snapshot_age_category").notNull(),
    snapshot_jenkel: text("snapshot_jenkel").notNull(),
    fee_amount: integer("fee_amount").notNull(),
    team_name: text("team_name"),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    index("registration_entries_registration_idx").on(table.registration_id),
  ],
);

export const registration_entry_members = sqliteTable(
  "registration_entry_members",
  {
    id: text("id").primaryKey(),
    entry_id: text("entry_id")
      .notNull()
      .references(() => registration_entries.id),
    athlete_profile_id: text("athlete_profile_id")
      .notNull()
      .references(() => athlete_profiles.id),
    position: integer("position").notNull(),
    snapshot_nama: text("snapshot_nama").notNull(),
    snapshot_nik: text("snapshot_nik").notNull(),
  },
  (table) => [
    uniqueIndex("registration_entry_members_position_unique").on(
      table.entry_id,
      table.position,
    ),
    index("registration_entry_members_entry_idx").on(table.entry_id),
  ],
);

export const event_athlete_claims = sqliteTable(
  "event_athlete_claims",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    nik: text("nik").notNull(),
    scope_key: text("scope_key").notNull(),
    registration_entry_id: text("registration_entry_id")
      .notNull()
      .references(() => registration_entries.id),
    created_at: text("created_at").notNull(),
  },
  (table) => [
    uniqueIndex("event_athlete_claims_unique").on(
      table.event_id,
      table.nik,
      table.scope_key,
    ),
    index("event_athlete_claims_event_nik_idx").on(table.event_id, table.nik),
  ],
);

export const invoices = sqliteTable(
  "invoices",
  {
    id: text("id").primaryKey(),
    submission_id: text("submission_id")
      .notNull()
      .unique()
      .references(() => submissions.id),
    number: text("number").notNull().unique(),
    amount: integer("amount").notNull(),
    method: text("method"),
    status: text("status").notNull().default("unpaid"),
    proof_file_id: text("proof_file_id"),
    rejection_reason: text("rejection_reason"),
    paid_at: text("paid_at"),
    verified_by: text("verified_by").references(() => users.id),
    verified_at: text("verified_at"),
    version: integer("version").notNull().default(1),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [index("invoices_status_idx").on(table.status)],
);

export const files = sqliteTable(
  "files",
  {
    id: text("id").primaryKey(),
    uploader_user_id: text("uploader_user_id").references(() => users.id),
    organizer_id: text("organizer_id"),
    event_id: text("event_id"),
    kind: text("kind").notNull(),
    telegram_chat_id: text("telegram_chat_id").notNull(),
    telegram_message_id: text("telegram_message_id").notNull(),
    telegram_file_id: text("telegram_file_id").notNull(),
    telegram_file_unique_id: text("telegram_file_unique_id"),
    mime: text("mime").notNull(),
    size_bytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    created_at: text("created_at").notNull(),
  },
  (table) => [
    index("files_kind_idx").on(table.kind),
    index("files_organizer_idx").on(table.organizer_id),
    index("files_event_idx").on(table.event_id),
  ],
);

export const submission_athlete_consents = sqliteTable(
  "submission_athlete_consents",
  {
    id: text("id").primaryKey(),
    submission_id: text("submission_id")
      .notNull()
      .references(() => submissions.id),
    athlete_profile_id: text("athlete_profile_id")
      .notNull()
      .references(() => athlete_profiles.id),
    file_id: text("file_id")
      .notNull()
      .references(() => files.id),
    created_at: text("created_at").notNull(),
    updated_at: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("submission_athlete_consents_unique").on(
      table.submission_id,
      table.athlete_profile_id,
    ),
    index("submission_athlete_consents_submission_idx").on(
      table.submission_id,
    ),
    index("submission_athlete_consents_athlete_idx").on(
      table.athlete_profile_id,
    ),
  ],
);

export const audit_logs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey(),
    actor_user_id: text("actor_user_id").references(() => users.id),
    actor_role: text("actor_role"),
    organizer_id: text("organizer_id"),
    event_id: text("event_id"),
    action: text("action").notNull(),
    target_type: text("target_type"),
    target_id: text("target_id"),
    meta_json: text("meta_json"),
    ip: text("ip"),
    created_at: text("created_at").notNull(),
  },
  (table) => [
    index("audit_logs_event_idx").on(table.event_id),
    index("audit_logs_organizer_idx").on(table.organizer_id),
    index("audit_logs_action_idx").on(table.action),
    index("audit_logs_created_idx").on(table.created_at),
  ],
);

export const rate_limits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  window_start: integer("window_start").notNull(),
  count: integer("count").notNull(),
  updated_at: text("updated_at").notNull(),
});

export const event_exports = sqliteTable(
  "event_exports",
  {
    id: text("id").primaryKey(),
    event_id: text("event_id")
      .notNull()
      .references(() => events.id),
    version: integer("version").notNull(),
    file_name: text("file_name").notNull(),
    counts_json: text("counts_json").notNull(),
    sha256: text("sha256").notNull(),
    generated_by: text("generated_by")
      .notNull()
      .references(() => users.id),
    generated_at: text("generated_at").notNull(),
  },
  (table) => [
    uniqueIndex("event_exports_event_version_unique").on(
      table.event_id,
      table.version,
    ),
  ],
);

export const backup_runs = sqliteTable(
  "backup_runs",
  {
    id: text("id").primaryKey(),
    created_at: text("created_at").notNull(),
    telegram_chat_id: text("telegram_chat_id"),
    telegram_message_id: text("telegram_message_id"),
    telegram_file_id: text("telegram_file_id"),
    file_name: text("file_name"),
    size_bytes: integer("size_bytes").notNull().default(0),
    sha256: text("sha256"),
    status: text("status").notNull(),
    error_message: text("error_message"),
    deleted_at: text("deleted_at"),
  },
  (table) => [index("backup_runs_status_idx").on(table.status)],
);

export const schema = {
  users,
  organizers,
  organizer_members,
  sessions,
  athlete_profiles,
  events,
  event_age_categories,
  event_tanding_classes,
  event_seni_categories,
  submissions,
  registrations,
  registration_entries,
  registration_entry_members,
  event_athlete_claims,
  invoices,
  files,
  audit_logs,
  rate_limits,
  event_exports,
  backup_runs,
};
