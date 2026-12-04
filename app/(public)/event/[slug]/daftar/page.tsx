import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { Wizard, type WizardClass, type WizardSeni } from "@/components/registration/Wizard";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  athlete_profiles,
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
} from "@/lib/db/schema";
import { getPublicEventBySlug } from "@/lib/public-events";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function RegistrationWizardPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const auth = await requireUser(`/event/${slug}/daftar`);
  const query = await searchParams;

  const event = await getPublicEventBySlug(slug);
  if (!event) {
    notFound();
  }

  const db = getDb();
  const [athletes, ageCategories, classes, seni] = await Promise.all([
    db
      .select()
      .from(athlete_profiles)
      .where(eq(athlete_profiles.user_id, auth.user.id)),
    db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, event.id)),
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, event.id)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, event.id)),
  ]);

  const ageName = new Map(ageCategories.map((row) => [row.id, row.name]));

  const wizardClasses: WizardClass[] = classes
    .filter((row) => row.is_active === 1)
    .map((row) => ({
      id: row.id,
      name: row.name,
      jenkel: row.jenkel,
      ageCategory: ageName.get(row.age_category_id) ?? "",
      feeOverride: row.fee_override,
      quota: row.quota,
      used: row.used_count,
    }));

  const wizardSeni: WizardSeni[] = seni
    .filter((row) => row.is_active === 1)
    .map((row) => ({
      id: row.id,
      name: row.name,
      jenkel: row.jenkel,
      ageCategory: ageName.get(row.age_category_id) ?? "",
      kategoriSeni: row.kategori_seni,
      teamSize: row.team_size,
      feeOverride: row.fee_override,
      quota: row.quota,
      used: row.used_count,
    }));

  if (event.status !== "published") {
    return (
      <main className="mx-auto max-w-2xl space-y-4 px-6 py-16">
        <h1 className="text-3xl font-semibold">Pendaftaran ditutup</h1>
        <p className="text-slate-400">
          Event ini tidak sedang membuka pendaftaran.
        </p>
        <Link
          className="inline-block rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950"
          href={`/event/${event.slug}`}
        >
          Kembali ke event
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href={`/event/${event.slug}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Daftar: {event.name}
        </h1>
        <p className="text-slate-400">
          Pilih atlet dan kategori, lalu ajukan pendaftaran.
        </p>
        {first(query.draft) ? (
          <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            Draft berhasil disimpan. Anda dapat melanjutkan dari halaman
            pendaftaran akun.
          </p>
        ) : null}
      </div>

      {athletes.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <h2 className="text-lg font-semibold">Belum ada profil atlet</h2>
          <p className="text-sm text-slate-400">
            Tambahkan profil atlet terlebih dahulu sebelum mendaftar.
          </p>
          <Link
            className="inline-block rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950"
            href="/akun/atlet/baru"
          >
            Tambah atlet
          </Link>
        </div>
      ) : (
        <Wizard
          athletes={athletes.map((row) => ({
            id: row.id,
            nama: row.nama,
            jenkel: row.jenkel,
          }))}
          classes={wizardClasses}
          eventName={event.name}
          eventSlug={event.slug}
          feePerEntry={event.feePerEntry}
          seniCategories={wizardSeni}
          seniMode={event.seniMode === "multiple" ? "multiple" : "single"}
        />
      )}
    </main>
  );
}