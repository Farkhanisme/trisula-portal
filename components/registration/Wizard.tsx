"use client";

import { useActionState, useMemo, useState } from "react";
import {
  editSubmissionFormAction,
  submitRegistrationFormAction,
  type RegistrationActionState,
} from "@/actions/registrations";
import {
  ActionBar,
  Alert,
  buttonClasses,
  inputClasses,
  selectClasses,
  Stepper,
} from "@/components/ui";
import type { AthleteSelection } from "@/lib/registration/submit";
import type { RegistrationScope } from "@/lib/registration/scope";
import { formatClassWeight } from "@/lib/format/weight";
import {
  emptyState,
  stateFromPayload,
  type AthleteState,
} from "@/lib/registration/wizard-state";

export type WizardAthlete = {
  id: string;
  nama: string;
  jenkel: string;
  requiresConsent?: boolean;
  profileComplete?: boolean;
};

export type WizardClass = {
  id: string;
  name: string;
  jenkel: string;
  ageCategory: string;
  weightMin: number | null;
  weightMax: number | null;
  feeOverride: number | null;
  quota: number | null;
  used: number;
};

export type WizardSeni = WizardClass & {
  kategoriSeni: string;
  teamSize: number;
};

function tandingLabel(sportClass: WizardClass): string {
  const parts = [sportClass.ageCategory, sportClass.name];
  const weight = formatClassWeight(sportClass.weightMin, sportClass.weightMax);
  if (weight) parts.push(weight);
  return parts.filter(Boolean).join(" · ");
}

type WizardProps = {
  eventSlug: string;
  eventName: string;
  feePerEntry: number;
  seniMode: "single" | "multiple";
  registrationScope: RegistrationScope;
  athletes: WizardAthlete[];
  classes: WizardClass[];
  seniCategories: WizardSeni[];
  mode?: "create" | "edit";
  submissionId?: string;
  submissionStatus?: string;
  initialPayload?: AthleteSelection[];
  initialTeamName?: string | null;
  initialKontingen?: string | null;
  initialPelatih?: string | null;
  initialNoPelatih?: string | null;
  legacySharedConflict?: boolean;
  recommendationLetterRequired?: boolean;
  existingRecommendationLetter?: boolean;
  existingGuardianConsents?: Record<string, boolean>;
};

function remaining(quota: number | null, used: number): string {
  return quota == null ? "Tanpa batas" : String(Math.max(quota - used, 0));
}

export function Wizard({
  eventSlug,
  eventName,
  feePerEntry,
  seniMode,
  registrationScope,
  athletes,
  classes,
  seniCategories,
  mode = "create",
  submissionId,
  submissionStatus,
  initialPayload,
  initialTeamName,
  initialKontingen,
  initialPelatih,
  initialNoPelatih,
  legacySharedConflict = false,
  recommendationLetterRequired = false,
  existingRecommendationLetter = false,
  existingGuardianConsents = {},
}: WizardProps) {
  const isEdit = mode === "edit";
  const initial = useMemo(
    () => stateFromPayload(initialPayload, registrationScope),
    [initialPayload, registrationScope],
  );
  const [state, formAction, pending] = useActionState<
    RegistrationActionState,
    FormData
  >(isEdit ? editSubmissionFormAction : submitRegistrationFormAction, null);
  const [step, setStep] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.ids);
  const [details, setDetails] = useState<Record<string, AthleteState>>(
    initial.details,
  );
  const [teamName, setTeamName] = useState(initialTeamName ?? "");
  const [kontingen, setKontingen] = useState(initialKontingen ?? "");
  const [pelatih, setPelatih] = useState(initialPelatih ?? "");
  const [noPelatih, setNoPelatih] = useState(initialNoPelatih ?? "");
  const [letterSelected, setLetterSelected] = useState(false);
  const [consentSelected, setConsentSelected] = useState<Record<string, boolean>>(
    {},
  );

  const selected = athletes.filter((athlete) =>
    selectedIds.includes(athlete.id),
  );

  function singleValue(detail: AthleteState): string {
    if (detail.tandingClassId) return `tanding:${detail.tandingClassId}`;
    const seniId = Object.keys(detail.seni)[0];
    return seniId ? `seni:${seniId}` : "";
  }

  function setSingleEntry(id: string, value: string) {
    if (!value) {
      patchDetail(id, { tandingClassId: "", seni: {} });
      return;
    }
    const [kind, categoryId] = value.split(":");
    if (kind === "tanding") {
      patchDetail(id, { tandingClassId: categoryId, seni: {} });
      return;
    }
    patchDetail(id, { tandingClassId: "", seni: { [categoryId]: [] } });
  }

  const membership = new Map<
    string,
    { ownerId: string; categoryId: string }
  >();
  if (registrationScope === "single_entry") {
    for (const [ownerId, detail] of Object.entries(details)) {
      if (!selectedIds.includes(ownerId)) continue;
      for (const [categoryId, memberIds] of Object.entries(detail.seni)) {
        for (const memberId of memberIds) {
          membership.set(memberId, { ownerId, categoryId });
        }
      }
    }
  }

  function toggleAthlete(id: string) {
    setSelectedIds((current) => {
      if (current.includes(id)) {
        setDetails((details) => {
          const next = { ...details };
          delete next[id];
          return next;
        });
        return current.filter((item) => item !== id);
      }
      setDetails((currentDetails) => ({
        ...currentDetails,
        [id]: currentDetails[id] ?? emptyState(),
      }));
      return [...current, id];
    });
  }

  function patchDetail(id: string, patch: Partial<AthleteState>) {
    setDetails((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptyState()), ...patch },
    }));
  }

  function toggleSeni(id: string, seniId: string) {
    setDetails((current) => {
      const athlete = current[id] ?? emptyState();
      const isActive = Boolean(athlete.seni[seniId]);
      let seni = { ...athlete.seni };

      if (isActive) {
        delete seni[seniId];
      } else {
        if (seniMode === "single") {
          seni = {};
        }
        seni[seniId] = [];
      }

      return { ...current, [id]: { ...athlete, seni } };
    });
  }

  function setTeamMembers(id: string, seniId: string, memberIds: string[]) {
    setDetails((current) => {
      const athlete = current[id] ?? emptyState();
      return {
        ...current,
        [id]: {
          ...athlete,
          seni: { ...athlete.seni, [seniId]: memberIds },
        },
      };
    });
  }

  const payload: AthleteSelection[] = useMemo(() => {
    return selected.map((athlete) => {
      const detail = details[athlete.id] ?? emptyState();
      const entries: AthleteSelection["entries"] = [];

      if (detail.tandingClassId) {
        entries.push({
          discipline: "tanding",
          classId: detail.tandingClassId,
        });
      }

      for (const [seniId, memberIds] of Object.entries(detail.seni)) {
        entries.push({
          discipline: "seni",
          seniCategoryId: seniId,
          participantIds: [athlete.id, ...memberIds],
        });
      }

      return {
        athleteId: athlete.id,
        kontingen: kontingen.trim() || null,
        pelatih: pelatih.trim() || null,
        noPelatih: noPelatih.trim() || null,
        entries,
      };
    });
  }, [selected, details, kontingen, pelatih, noPelatih]);

  const total = useMemo(() => {
    let amount = 0;
    for (const selection of payload) {
      for (const entry of selection.entries) {
        if (entry.discipline === "tanding") {
          const sportClass = classes.find((item) => item.id === entry.classId);
          amount += sportClass?.feeOverride ?? feePerEntry;
        } else {
          const category = seniCategories.find(
            (item) => item.id === entry.seniCategoryId,
          );
          amount += category?.feeOverride ?? feePerEntry;
        }
      }
    }
    return amount;
  }, [payload, classes, seniCategories, feePerEntry]);

  const participantIds = useMemo(() => {
    const ids = new Set<string>();
    for (const selection of payload) {
      ids.add(selection.athleteId);
      for (const entry of selection.entries) {
        if (entry.discipline === "seni") {
          for (const participantId of entry.participantIds) {
            ids.add(participantId);
          }
        }
      }
    }
    return ids;
  }, [payload]);

  const minorAthletes = useMemo(
    () =>
      athletes.filter(
        (athlete) => participantIds.has(athlete.id) && athlete.requiresConsent,
      ),
    [athletes, participantIds],
  );

  const incompleteAthletes = useMemo(
    () =>
      athletes.filter(
        (athlete) =>
          participantIds.has(athlete.id) && athlete.profileComplete === false,
      ),
    [athletes, participantIds],
  );

  const consentsReady = minorAthletes.every(
    (athlete) => consentSelected[athlete.id] || existingGuardianConsents[athlete.id],
  );

  const canSubmit =
    payload.length > 0 &&
    incompleteAthletes.length === 0 &&
    consentsReady &&
    (!recommendationLetterRequired ||
      letterSelected ||
      existingRecommendationLetter);

  const primaryButtonClass = buttonClasses();
  const subtleButtonClass = buttonClasses({ variant: "secondary" });

  return (
    <div className="space-y-6">
      <Stepper
        current={step - 1}
        steps={["Atlet", "Kategori", "Tinjau"]}
      />

      {state?.error ? <Alert tone="danger">{state.error}</Alert> : null}

      {initial.trimmed ? (
        <Alert tone="warning">
          Pilihan sebelumnya melebihi aturan satu entri per atlet. Hanya entri
          pertama yang dipertahankan; periksa kembali sebelum mengajukan.
        </Alert>
      ) : null}

      {step === 1 ? (
        <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-lg font-semibold">Pilih atlet</h2>
          <p className="text-sm text-muted">
            Pilih satu atau beberapa atlet dari akun Anda.
          </p>
          <label className="block space-y-1 text-xs text-foreground">
            <span className="block font-medium">Nama tim (opsional)</span>
            <input
              className={inputClasses}
              onChange={(event) => setTeamName(event.target.value)}
              placeholder="mis. Tim Tieng"
              value={teamName}
            />
            <span className="block text-xs text-muted">
              Opsional. Wajib diisi hanya jika mengikuti kategori seni beregu
              (tim). Membantu penyelenggara membedakan tim dari kontingen yang
              sama.
            </span>
          </label>
          {legacySharedConflict ? (
            <Alert tone="warning">
              Data lama memiliki kontingen atau pelatih yang berbeda antar
              atlet. Nilai dari atlet pertama dipakai untuk semua; periksa
              kembali sebelum menyimpan.
            </Alert>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-xs text-foreground">
              <span className="block font-medium">Kontingen</span>
              <input
                className={inputClasses}
                onChange={(event) => setKontingen(event.target.value)}
                value={kontingen}
              />
            </label>
            <label className="space-y-1 text-xs text-foreground">
              <span className="block font-medium">
                Pelatih <span className="font-normal text-muted">(wajib)</span>
              </span>
              <input
                aria-required="true"
                className={inputClasses}
                onChange={(event) => setPelatih(event.target.value)}
                required
                value={pelatih}
              />
            </label>
            <label className="space-y-1 text-xs text-foreground">
              <span className="block font-medium">
                No. pelatih{" "}
                <span className="font-normal text-muted">(wajib)</span>
              </span>
              <input
                aria-required="true"
                autoComplete="tel"
                className={inputClasses}
                inputMode="tel"
                onChange={(event) => setNoPelatih(event.target.value)}
                required
                value={noPelatih}
              />
            </label>
          </div>
          <p className="text-xs text-muted">
            Kontingen, pelatih, dan no. pelatih wajib diisi sebelum mengajukan.
            Data tersebut berlaku untuk semua atlet dalam pengajuan ini.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {athletes.map((athlete) => (
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                  selectedIds.includes(athlete.id)
                    ? "border-primary/60 bg-primary-soft"
                    : "border-border bg-surface-2"
                }`}
                data-testid={`wizard-athlete-${athlete.id}`}
                key={athlete.id}
              >
                <input
                  checked={selectedIds.includes(athlete.id)}
                  className="h-5 w-5 shrink-0"
                  onChange={() => toggleAthlete(athlete.id)}
                  type="checkbox"
                />
                <span>
                  <span className="block font-medium text-foreground">
                    {athlete.nama}
                  </span>
                  <span className="text-xs text-muted">
                    {athlete.jenkel}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <ActionBar>
            <span aria-hidden="true" />
            <button
              className={primaryButtonClass}
              disabled={selectedIds.length === 0}
              onClick={() => setStep(2)}
              type="button"
            >
              Lanjut pilih kategori
            </button>
          </ActionBar>
        </section>
      ) : null}

      {step === 2 ? (
        <section className="space-y-5">
          {registrationScope === "single_entry" ? (
            <Alert tone="warning">
              Event ini hanya mengizinkan satu kategori per atlet. Keikutsertaan
              sebagai anggota tim seni juga dihitung sebagai entri atlet
              tersebut.
            </Alert>
          ) : null}
          {selected.map((athlete) => {
            const detail = details[athlete.id] ?? emptyState();
            const athleteClasses = classes.filter(
              (item) => item.jenkel === athlete.jenkel,
            );
            const athleteSeni = seniCategories.filter(
              (item) => item.jenkel === athlete.jenkel,
            );
            const membershipInfo = membership.get(athlete.id);
            const owner = membershipInfo
              ? athletes.find((item) => item.id === membershipInfo.ownerId)
              : undefined;
            const memberCategory = membershipInfo
              ? seniCategories.find(
                  (item) => item.id === membershipInfo.categoryId,
                )
              : undefined;
            const isPureTeamMember =
              registrationScope === "single_entry" &&
              Boolean(membershipInfo) &&
              singleValue(detail) === "";
            const singleSeniId = Object.keys(detail.seni)[0] ?? "";
            const singleSeni = singleSeniId
              ? athleteSeni.find((item) => item.id === singleSeniId)
              : undefined;

            return (
              <details
                className="rounded-2xl border border-border bg-surface shadow-sm"
                key={athlete.id}
                open
              >
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 p-5 text-lg font-semibold">
                  <span>{athlete.nama}</span>
                  <span className="text-xs font-normal text-muted">
                    {athlete.jenkel}
                  </span>
                </summary>
                <div className="space-y-4 px-5 pb-5">

                {isPureTeamMember ? (
                  <p className="text-sm text-muted">
                    Terdaftar sebagai anggota tim {memberCategory?.name} milik{" "}
                    {owner?.nama}.
                  </p>
                ) : registrationScope === "single_entry" ? (
                  <div className="space-y-3">
                    <label className="block space-y-1 text-xs text-foreground">
                      <span className="block font-medium">Kategori</span>
                      <select
                        aria-label="Pilih satu kategori"
                        className={selectClasses}
                        onChange={(event) =>
                          setSingleEntry(athlete.id, event.target.value)
                        }
                        value={singleValue(detail)}
                      >
                        <option value="">Pilih kategori</option>
                        {athleteClasses.map((sportClass) => (
                          <option
                            key={`tanding-${sportClass.id}`}
                            value={`tanding:${sportClass.id}`}
                          >
                            Tanding · {tandingLabel(sportClass)} (sisa{" "}
                            {remaining(sportClass.quota, sportClass.used)})
                          </option>
                        ))}
                        {athleteSeni.map((category) => (
                          <option
                            key={`seni-${category.id}`}
                            value={`seni:${category.id}`}
                          >
                            Seni · {category.ageCategory} · {category.name} ·{" "}
                            {category.kategoriSeni}
                          </option>
                        ))}
                      </select>
                    </label>

                    {singleSeni && singleSeni.teamSize > 1 ? (
                      <div className="space-y-1 rounded-xl border border-border bg-surface-2 p-3">
                        <p className="text-xs text-muted">
                          Pilih {singleSeni.teamSize - 1} anggota lain:
                        </p>
                        {selected
                          .filter(
                            (item) =>
                              item.id !== athlete.id &&
                              item.jenkel === athlete.jenkel,
                          )
                          .map((member) => {
                            const current = detail.seni[singleSeniId] ?? [];
                            const checked = current.includes(member.id);
                            const memberDetail =
                              details[member.id] ?? emptyState();
                            const hasOwnEntry =
                              singleValue(memberDetail) !== "";
                            const otherMembership = membership.get(member.id);
                            const inOtherTeam = Boolean(
                              otherMembership &&
                                !(
                                  otherMembership.ownerId === athlete.id &&
                                  otherMembership.categoryId === singleSeniId
                                ),
                            );
                            const disabled =
                              !checked && (hasOwnEntry || inOtherTeam);

                            return (
                              <label
                                className={`flex items-center gap-2 text-xs text-muted ${
                                  disabled ? "opacity-60" : ""
                                }`}
                                key={member.id}
                              >
                                <input
                                  checked={checked}
                                  className="h-5 w-5 shrink-0"
                                  disabled={disabled}
                                  onChange={(event) => {
                                    const next = event.target.checked
                                      ? [...current, member.id]
                                      : current.filter(
                                          (id) => id !== member.id,
                                        );
                                    setTeamMembers(
                                      athlete.id,
                                      singleSeniId,
                                      next,
                                    );
                                  }}
                                  type="checkbox"
                                />
                                {member.nama}
                                {!checked && hasOwnEntry
                                  ? " · kosongkan kategorinya dulu"
                                  : ""}
                                {!checked && !hasOwnEntry && inOtherTeam
                                  ? " · sudah masuk tim lain"
                                  : ""}
                              </label>
                            );
                          })}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <>
                    <label className="block space-y-1 text-xs text-foreground">
                      <span className="block font-medium">
                        Kelas tanding (maksimal satu)
                      </span>
                      <select
                        className={selectClasses}
                        onChange={(event) =>
                          patchDetail(athlete.id, {
                            tandingClassId: event.target.value,
                          })
                        }
                        value={detail.tandingClassId}
                      >
                        <option value="">Tidak ikut tanding</option>
                        {athleteClasses.map((sportClass) => (
                          <option key={sportClass.id} value={sportClass.id}>
                            {tandingLabel(sportClass)} (sisa{" "}
                            {remaining(sportClass.quota, sportClass.used)})
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-foreground">
                        Kategori seni{" "}
                        {seniMode === "single"
                          ? "(maksimal satu total)"
                          : "(maksimal satu per kategori)"}
                      </p>
                      {athleteSeni.length === 0 ? (
                        <p className="text-xs text-muted">
                          Tidak ada kategori seni untuk jenkel ini.
                        </p>
                      ) : (
                        athleteSeni.map((category) => {
                          const checked = Boolean(detail.seni[category.id]);
                          const others = selected.filter(
                            (item) =>
                              item.id !== athlete.id &&
                              item.jenkel === athlete.jenkel,
                          );

                          return (
                            <div
                              className="space-y-2 rounded-xl border border-border bg-surface-2 p-3"
                              key={category.id}
                            >
                              <label className="flex items-center gap-2 text-sm text-foreground">
                                <input
                                  checked={checked}
                                  className="h-5 w-5 shrink-0"
                                  onChange={() =>
                                    toggleSeni(athlete.id, category.id)
                                  }
                                  type="checkbox"
                                />
                                {category.ageCategory} · {category.name} ·{" "}
                                {category.kategoriSeni} (tim{" "}
                                {category.teamSize}, sisa{" "}
                                {remaining(category.quota, category.used)})
                              </label>

                              {checked && category.teamSize > 1 ? (
                                <div className="ml-6 space-y-1">
                                  <p className="text-xs text-muted">
                                    Pilih {category.teamSize - 1} anggota lain:
                                  </p>
                                  {others.map((member) => (
                                    <label
                                      className="flex items-center gap-2 text-xs text-muted"
                                      key={member.id}
                                    >
                                      <input
                                        checked={(
                                          detail.seni[category.id] ?? []
                                        ).includes(member.id)}
                                        className="h-5 w-5 shrink-0"
                                        onChange={(event) => {
                                          const current =
                                            detail.seni[category.id] ?? [];
                                          const next = event.target.checked
                                            ? [...current, member.id]
                                            : current.filter(
                                                (id) => id !== member.id,
                                              );
                                          setTeamMembers(
                                            athlete.id,
                                            category.id,
                                            next,
                                          );
                                        }}
                                        type="checkbox"
                                      />
                                      {member.nama}
                                    </label>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </>
                )}
                </div>
              </details>
            );
          })}

          <ActionBar>
            <button
              className={subtleButtonClass}
              onClick={() => setStep(1)}
              type="button"
            >
              Kembali
            </button>
            <button
              className={primaryButtonClass}
              onClick={() => setStep(3)}
              type="button"
            >
              Lanjut tinjau
            </button>
          </ActionBar>
        </section>
      ) : null}

      {step === 3 ? (
        <form action={formAction} className="space-y-4">
          <input name="event_slug" type="hidden" value={eventSlug} />
          <input name="payload" type="hidden" value={JSON.stringify(payload)} />
          <input name="team_name" type="hidden" value={teamName} />
          <input name="kontingen" type="hidden" value={kontingen} />
          <input name="pelatih" type="hidden" value={pelatih} />
          <input name="no_pelatih" type="hidden" value={noPelatih} />
          {isEdit && submissionId ? (
            <input name="submission_id" type="hidden" value={submissionId} />
          ) : null}

          <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Tinjau pendaftaran</h2>
            <p className="text-sm text-muted">{eventName}</p>
            <p className="text-sm text-muted">
              Kontingen: {kontingen.trim() || "-"} · Pelatih:{" "}
              {pelatih.trim() || "-"}
              {noPelatih.trim() ? ` · ${noPelatih.trim()}` : ""}
            </p>

            {payload.length === 0 ? (
              <p className="text-sm text-danger-foreground">
                Pilih minimal satu atlet.
              </p>
            ) : (
              <div className="space-y-3">
                {payload.map((selection) => {
                  const athlete = athletes.find(
                    (item) => item.id === selection.athleteId,
                  );
                  return (
                    <div
                      className="rounded-xl border border-border bg-surface-2 p-3 text-sm"
                      key={selection.athleteId}
                    >
                      <p className="font-medium text-foreground">
                        {athlete?.nama}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-xs text-muted">
                        {selection.entries.map((entry, index) => {
                          if (entry.discipline === "tanding") {
                            const sportClass = classes.find(
                              (item) => item.id === entry.classId,
                            );
                            return (
                              <li key={index}>
                                Tanding: {sportClass ? tandingLabel(sportClass) : ""}
                              </li>
                            );
                          }
                          const category = seniCategories.find(
                            (item) => item.id === entry.seniCategoryId,
                          );
                          return (
                            <li key={index}>
                              Seni: {category?.ageCategory} · {category?.name} (
                              {entry.participantIds.length} atlet)
                            </li>
                          );
                        })}
                        {selection.entries.length === 0 ? (
                          <li className="text-danger-foreground">
                            Belum ada kategori dipilih.
                          </li>
                        ) : null}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-lg font-semibold text-primary-text">
              Total biaya: Rp {total.toLocaleString("id-ID")}
            </p>
          </section>

          <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">
                Surat rekomendasi kontingen
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  recommendationLetterRequired
                    ? "bg-warning-soft text-warning-foreground"
                    : "bg-surface-2 text-muted"
                }`}
              >
                {recommendationLetterRequired ? "Wajib" : "Opsional"}
              </span>
            </div>
            <p className="text-sm text-muted">
              Satu surat berlaku untuk semua atlet dalam pengajuan ini. Format
              PDF, JPG, atau PNG, maksimal 4 MB.
            </p>
            <p className="text-xs text-muted">
              Surat diunggah saat Anda mengajukan, bukan saat menyimpan draft.
            </p>
            {existingRecommendationLetter && !letterSelected ? (
              <p className="text-sm text-success-foreground">
                Surat rekomendasi sudah diunggah. Pilih file baru untuk
                menggantinya.
              </p>
            ) : null}
            <input
              accept="application/pdf,image/jpeg,image/png"
              className="block w-full text-sm text-muted file:mr-3 file:rounded-[10px] file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground"
              name="recommendation_letter"
              onChange={(event) =>
                setLetterSelected(Boolean(event.target.files?.[0]))
              }
              type="file"
            />
            {recommendationLetterRequired &&
            !letterSelected &&
            !existingRecommendationLetter ? (
              <p className="text-sm text-danger-foreground">
                Surat rekomendasi wajib diunggah sebelum mengajukan.
              </p>
            ) : null}
          </section>

          {incompleteAthletes.length > 0 ? (
            <section className="space-y-3 rounded-2xl border border-warning/30 bg-warning-soft p-5">
              <h2 className="text-lg font-semibold text-foreground">
                Lengkapi profil atlet
              </h2>
              <p className="text-sm text-warning-foreground">
                Alamat dan tanggal lahir wajib lengkap sebelum mengajukan.
                Buka profil di tab baru agar pilihan di halaman ini tidak
                hilang.
              </p>
              <ul className="space-y-1 text-sm">
                {incompleteAthletes.map((athlete) => (
                  <li key={athlete.id}>
                    <a
                      className="font-medium text-primary-text underline-offset-4 hover:underline"
                      href={`/akun/atlet/${athlete.id}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      {athlete.nama}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {minorAthletes.length > 0 ? (
            <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">
                  Surat persetujuan wali
                </h2>
                <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning-foreground">
                  Wajib untuk atlet di bawah 18 tahun
                </span>
              </div>
              <p className="text-sm text-muted">
                Satu surat untuk satu atlet. Format PDF, JPG, atau PNG,
                maksimal 4 MB. Surat diunggah saat mengajukan, bukan saat
                menyimpan draft.
              </p>

              <div className="space-y-3">
                {minorAthletes.map((athlete) => (
                  <div
                    className="rounded-xl border border-border bg-surface-2 p-3"
                    key={athlete.id}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-foreground">
                        {athlete.nama}
                      </p>
                      {existingGuardianConsents[athlete.id] &&
                      !consentSelected[athlete.id] ? (
                        <span className="text-xs font-medium text-success-foreground">
                          Sudah diunggah
                        </span>
                      ) : (
                        <span className="text-xs text-warning-foreground">
                          Belum ada surat
                        </span>
                      )}
                    </div>
                    <input
                      accept="application/pdf,image/jpeg,image/png"
                      className="mt-2 block w-full text-sm text-muted file:mr-3 file:rounded-[10px] file:border-0 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground"
                      name={`guardian_consent_${athlete.id}`}
                      onChange={(event) =>
                        setConsentSelected((current) => ({
                          ...current,
                          [athlete.id]: Boolean(event.target.files?.[0]),
                        }))
                      }
                      type="file"
                    />
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <ActionBar>
            <div className="flex flex-wrap items-center gap-3">
              <button
                className={subtleButtonClass}
                onClick={() => {
                  setStep(2);
                  setLetterSelected(false);
                  setConsentSelected({});
                }}
                type="button"
              >
                Kembali
              </button>
              <span className="text-sm font-semibold text-primary-text">
                Total: Rp {total.toLocaleString("id-ID")}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {isEdit && submissionStatus !== "draft" ? (
                <button
                  className={primaryButtonClass}
                  disabled={pending || !canSubmit}
                  name="intent"
                  type="submit"
                  value="update"
                >
                  {pending ? "Memproses…" : "Simpan perubahan"}
                </button>
              ) : (
                <>
                  <button
                    className={subtleButtonClass}
                    disabled={pending || payload.length === 0}
                    name="intent"
                    type="submit"
                    value="draft"
                  >
                    Simpan draft
                  </button>
                  <button
                    className={primaryButtonClass}
                    disabled={pending || !canSubmit}
                    name="intent"
                    type="submit"
                    value="submit"
                  >
                    {pending ? "Memproses…" : "Ajukan pendaftaran"}
                  </button>
                </>
              )}
            </div>
          </ActionBar>
        </form>
      ) : null}
    </div>
  );
}
