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
import { parseRegistrationScope } from "@/lib/registration/scope";
import { isProfileComplete } from "@/lib/registration/document-requirements";
import { isUnder18At } from "@/lib/registration/guardian-consent";
import { Alert, buttonClasses, Card, PageContainer } from "@/components/ui";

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
      weightMin: row.weight_min,
      weightMax: row.weight_max,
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
      weightMin: null,
      weightMax: null,
      kategoriSeni: row.kategori_seni,
      teamSize: row.team_size,
      feeOverride: row.fee_override,
      quota: row.quota,
      used: row.used_count,
    }));

  if (event.status !== "published") {
    return (
      <PageContainer className="space-y-4 py-16" size="narrow">
        <h1 className="text-3xl font-semibold">Pendaftaran ditutup</h1>
        <p className="text-muted">
          Event ini tidak sedang membuka pendaftaran.
        </p>
        <Link
          className={buttonClasses()}
          href={`/event/${event.slug}`}
        >
          Kembali ke event
        </Link>
      </PageContainer>
    );
  }

  return (
    <PageContainer className="space-y-6" size="wide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/event/${event.slug}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Daftar: {event.name}
        </h1>
        <p className="text-muted">
          Pilih atlet dan kategori, lalu ajukan pendaftaran.
        </p>
        {first(query.draft) ? (
          <Alert tone="success">
            Draft berhasil disimpan. Anda dapat melanjutkan dari halaman
            pendaftaran akun.
          </Alert>
        ) : null}
      </div>

      {athletes.length === 0 ? (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Belum ada profil atlet</h2>
          <p className="text-sm text-muted">
            Tambahkan profil atlet terlebih dahulu sebelum mendaftar.
          </p>
          <Link
            className={buttonClasses()}
            href="/akun/atlet/baru"
          >
            Tambah atlet
          </Link>
        </Card>
      ) : (
        <Wizard
          athletes={athletes.map((row) => ({
            id: row.id,
            nama: row.nama,
            jenkel: row.jenkel,
            profileComplete: isProfileComplete(row),
            requiresConsent:
              isUnder18At(row.tanggal_lahir, event.eventDate) === true,
          }))}
          classes={wizardClasses}
          eventName={event.name}
          eventSlug={event.slug}
          feePerEntry={event.feePerEntry}
          recommendationLetterRequired={
            event.recommendationLetterRequired === 1
          }
          registrationScope={
            parseRegistrationScope(event.registrationScope) ?? "open"
          }
          seniCategories={wizardSeni}
          seniMode={event.seniMode === "multiple" ? "multiple" : "single"}
        />
      )}
    </PageContainer>
  );
}
