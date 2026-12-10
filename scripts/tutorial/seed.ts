/**
 * Seed data demo untuk video tutorial pendaftaran atlet.
 *
 * Jalankan dengan database Turso lokal yang khusus demo:
 *   TURSO_DATABASE_URL=file:/tmp/opencode/tutorial/demo.db \
 *     bun scripts/tutorial/seed.ts
 */
import { createClient } from "@libsql/client";

const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  throw new Error("TURSO_DATABASE_URL wajib diisi");
}

const db = createClient({ url });
const now = new Date().toISOString();

const EVENT_ID = "tutorial-event";
const ORG_ID = "tutorial-org";

await db.batch(
  [
    `DELETE FROM event_athlete_claims WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM invoices WHERE submission_id IN (SELECT id FROM submissions WHERE event_id = '${EVENT_ID}')`,
    `DELETE FROM registration_entry_members WHERE entry_id IN (SELECT id FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = '${EVENT_ID}'))`,
    `DELETE FROM registration_entries WHERE registration_id IN (SELECT id FROM registrations WHERE event_id = '${EVENT_ID}')`,
    `DELETE FROM registrations WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM submissions WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM event_seni_categories WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM event_tanding_classes WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM event_age_categories WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM audit_logs WHERE event_id = '${EVENT_ID}'`,
    `DELETE FROM events WHERE id = '${EVENT_ID}'`,
    `DELETE FROM organizers WHERE id = '${ORG_ID}'`,
    `DELETE FROM files WHERE uploader_user_id IN (SELECT id FROM users WHERE username IN ('budi-trisula', 'sari-trisula'))`,
    `DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE username IN ('budi-trisula', 'sari-trisula'))`,
    `DELETE FROM athlete_profiles WHERE user_id IN (SELECT id FROM users WHERE username IN ('budi-trisula', 'sari-trisula'))`,
    `DELETE FROM users WHERE username IN ('budi-trisula', 'sari-trisula')`,
  ].map((sql) => ({ sql, args: [] })),
  "write",
);

const ageCategories = [
  { id: "tut-ac-dini", name: "Usia Dini", order: 0 },
  { id: "tut-ac-pra", name: "Pra Remaja", order: 1 },
  { id: "tut-ac-remaja", name: "Remaja", order: 2 },
  { id: "tut-ac-dewasa", name: "Dewasa", order: 3 },
];

const statements = [
  {
    sql: `INSERT INTO organizers (id, name, slug, description, contact_name, contact_phone, contact_email, status, approved_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?)`,
    args: [
      ORG_ID,
      "Trisula Navatara",
      "trisula-navatara",
      "Penyelenggara kejuaraan pencak silat antar kontingen.",
      "Panitia Trisula",
      "081234567890",
      "panitia@trisula.example",
      now,
      now,
      now,
    ],
  },
  {
    sql: `INSERT INTO events
      (id, organizer_id, slug, name, description, venue, city, event_date,
       event_end_date, registration_open_at, registration_close_at, timezone,
       status, contact_name, contact_phone, fee_per_entry, seni_mode,
       registration_scope, recommendation_letter_required, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Asia/Jakarta', 'published',
       ?, ?, 150000, 'multiple', 'open', 1, ?, ?)`,
    args: [
      EVENT_ID,
      ORG_ID,
      "kejuaraan-nusantara-2026",
      "Kejuaraan Pencak Silat Nusantara 2026",
      "Kejuaraan antar kontingen untuk kategori tanding dan seni. Daftarkan atlet terbaik kontingen Anda.",
      "GOR Ciracas",
      "Jakarta",
      "2027-02-14",
      "2027-02-15",
      "2026-12-01T00:00:00.000Z",
      "2027-01-31T23:59:59.000Z",
      "Panitia Trisula",
      "081234567890",
      now,
      now,
    ],
  },
  ...ageCategories.map((category) => ({
    sql: `INSERT INTO event_age_categories (id, event_id, name, order_index, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
    args: [category.id, EVENT_ID, category.name, category.order, now, now],
  })),
];

const classes: Array<{
  age: string;
  jenkel: "Putra" | "Putri";
  name: string;
  min: number;
  max: number;
}> = [];

const weightSets: Array<{ age: string; ranges: Array<[string, number, number]> }> = [
  {
    age: "tut-ac-dini",
    ranges: [
      ["Under A", 24, 26],
      ["A", 26, 28],
      ["B", 28, 30],
    ],
  },
  {
    age: "tut-ac-pra",
    ranges: [
      ["A", 33, 36],
      ["B", 36, 39],
      ["C", 39, 42],
    ],
  },
  {
    age: "tut-ac-remaja",
    ranges: [
      ["A", 39, 43],
      ["B", 43, 47],
      ["C", 47, 51],
    ],
  },
  {
    age: "tut-ac-dewasa",
    ranges: [
      ["Under A", 45, 50],
      ["A", 50, 55],
      ["B", 55, 60],
      ["C", 60, 65],
      ["D", 65, 70],
      ["E", 70, 75],
    ],
  },
];

for (const set of weightSets) {
  for (const jenkel of ["Putra", "Putri"] as const) {
    for (const [name, min, max] of set.ranges) {
      classes.push({ age: set.age, jenkel, name, min, max });
    }
  }
}

for (const [index, item] of classes.entries()) {
  statements.push({
    sql: `INSERT INTO event_tanding_classes
      (id, event_id, age_category_id, jenkel, name, weight_min, weight_max,
       quota, used_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 32, 0, ?, ?)`,
    args: [
      `tut-class-${index}`,
      EVENT_ID,
      item.age,
      item.jenkel,
      item.name,
      item.min,
      item.max,
      now,
      now,
    ],
  });
}

const seni = [
  { id: "tut-seni-1", jenkel: "Putra", name: "Seni Tunggal Putra", kategori: "TUNGGAL", size: 1 },
  { id: "tut-seni-2", jenkel: "Putri", name: "Seni Tunggal Putri", kategori: "TUNGGAL", size: 1 },
  { id: "tut-seni-3", jenkel: "Putra", name: "Seni Ganda Putra", kategori: "GANDA", size: 2 },
  { id: "tut-seni-4", jenkel: "Putri", name: "Seni Ganda Putri", kategori: "GANDA", size: 2 },
];

for (const item of seni) {
  statements.push({
    sql: `INSERT INTO event_seni_categories
      (id, event_id, age_category_id, jenkel, name, kategori_seni, team_size,
       quota, used_count, created_at, updated_at)
      VALUES (?, ?, 'tut-ac-dewasa', ?, ?, ?, ?, 24, 0, ?, ?)`,
    args: [item.id, EVENT_ID, item.jenkel, item.name, item.kategori, item.size, now, now],
  });
}

await db.batch(statements, "write");
await db.close();

console.log(`Seed selesai: event kejuaraan-nusantara-2026 (${classes.length} kelas tanding).`);
