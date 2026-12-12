import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { Wizard, type WizardClass, type WizardSeni } from "@/components/registration/Wizard";
import { PageContainer } from "@/components/ui";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  athlete_profiles,
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
} from "@/lib/db/schema";
import { getUserSubmissionDetail } from "@/lib/registration/queries";
import { parseRegistrationScope } from "@/lib/registration/scope";
import { isProfileComplete } from "@/lib/registration/document-requirements";
import { isUnder18At, listSubmissionConsents } from "@/lib/registration/guardian-consent";
import { resolveStoredSharedFields } from "@/lib/registration/shared-fields";
import type { AthleteSelection } from "@/lib/registration/submit";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function EditSubmissionPage({ params }: PageProps) {
  const auth = await requireUser();
  const { id } = await params;

  const detail = await getUserSubmissionDetail(id, auth.user.id);
  if (!detail) {
    notFound();
  }

  const hasVerifiedOrRejected = detail.registrations.some(
    (row) =>
      row.registration.status === "verified" ||
      row.registration.status === "rejected",
  );
  const locked =
    hasVerifiedOrRejected ||
    detail.submission.status === "cancelled" ||
    (detail.invoice !== null &&
      detail.invoice.status !== "unpaid" &&
      detail.invoice.status !== "rejected");

  if (locked) {
    redirect(`/akun/pendaftaran/${id}?error=terkunci`);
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
      .where(eq(event_age_categories.event_id, detail.event.id)),
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, detail.event.id)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, detail.event.id)),
  ]);
  const consents = await listSubmissionConsents(id, db);
  const existingGuardianConsents = Object.fromEntries(
    consents.map((row) => [row.athleteProfileId, true]),
  );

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

  const initialPayload: AthleteSelection[] = detail.registrations.map(
    ({ registration, entries }) => ({
      athleteId: registration.athlete_profile_id,
      kontingen: registration.snapshot_kontingen,
      pelatih: registration.snapshot_pelatih,
      noPelatih: registration.snapshot_no_pelatih,
      entries: entries.map(({ entry, members }) =>
        entry.discipline === "tanding"
          ? {
              discipline: "tanding" as const,
              classId: entry.tanding_class_id ?? "",
            }
          : {
              discipline: "seni" as const,
              seniCategoryId: entry.seni_category_id ?? "",
              participantIds: members.map(
                (member) => member.athlete_profile_id,
              ),
            },
      ),
    }),
  );

  const scope =
    parseRegistrationScope(detail.event.registration_scope) ?? "open";
  const registeredAthleteIds = new Set(
    detail.registrations.map((row) => row.registration.athlete_profile_id),
  );
  const teamMembers = new Map<string, AthleteSelection>();

  if (scope === "single_entry") {
    for (const { entries } of detail.registrations) {
      for (const { members } of entries) {
        for (const member of members) {
          const id = member.athlete_profile_id;
          if (registeredAthleteIds.has(id) || teamMembers.has(id)) continue;
          teamMembers.set(id, {
            athleteId: id,
            kontingen: null,
            pelatih: null,
            noPelatih: null,
            entries: [],
          });
        }
      }
    }
  }

  const wizardPayload = [...initialPayload, ...teamMembers.values()];
  const { fields: sharedFields, hasLegacyConflict } =
    resolveStoredSharedFields(
      {
        kontingen: detail.submission.kontingen,
        pelatih: detail.submission.pelatih,
        noPelatih: detail.submission.no_pelatih,
      },
      detail.registrations.map(({ registration }) => ({
        kontingen: registration.snapshot_kontingen,
        pelatih: registration.snapshot_pelatih,
        noPelatih: registration.snapshot_no_pelatih,
      })),
    );

  return (
    <PageContainer size="wide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/akun/pendaftaran/${id}`}
        >
          ← Kembali ke pengajuan
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Edit pengajuan
        </h1>
        <p className="text-muted">{detail.event.name}</p>
      </div>

      <Wizard
        athletes={athletes.map((row) => ({
          id: row.id,
          nama: row.nama,
          jenkel: row.jenkel,
          profileComplete: isProfileComplete(row),
          requiresConsent:
            isUnder18At(row.tanggal_lahir, detail.event.event_date) === true,
        }))}
        classes={wizardClasses}
        eventName={detail.event.name}
        eventSlug={detail.event.slug}
        feePerEntry={detail.event.fee_per_entry}
        initialPayload={wizardPayload}
        initialTeamName={detail.submission.team_name}
        initialKontingen={sharedFields.kontingen}
        initialPelatih={sharedFields.pelatih}
        initialNoPelatih={sharedFields.noPelatih}
        legacySharedConflict={hasLegacyConflict}
        existingGuardianConsents={existingGuardianConsents}
        existingRecommendationLetter={Boolean(
          detail.submission.recommendation_file_id,
        )}
        mode="edit"
        recommendationLetterRequired={
          detail.event.recommendation_letter_required === 1
        }
        registrationScope={scope}
        seniCategories={wizardSeni}
        seniMode={detail.event.seni_mode === "multiple" ? "multiple" : "single"}
        submissionId={detail.submission.id}
        submissionStatus={detail.submission.status}
      />
    </PageContainer>
  );
}