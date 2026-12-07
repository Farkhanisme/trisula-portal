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

export type WizardAthlete = {
  id: string;
  nama: string;
  jenkel: string;
};

export type WizardClass = {
  id: string;
  name: string;
  jenkel: string;
  ageCategory: string;
  feeOverride: number | null;
  quota: number | null;
  used: number;
};

export type WizardSeni = WizardClass & {
  kategoriSeni: string;
  teamSize: number;
};

type WizardProps = {
  eventSlug: string;
  eventName: string;
  feePerEntry: number;
  seniMode: "single" | "multiple";
  athletes: WizardAthlete[];
  classes: WizardClass[];
  seniCategories: WizardSeni[];
  mode?: "create" | "edit";
  submissionId?: string;
  submissionStatus?: string;
  initialPayload?: AthleteSelection[];
  initialTeamName?: string | null;
  recommendationLetterRequired?: boolean;
  existingRecommendationLetter?: boolean;
};

type AthleteState = {
  kontingen: string;
  pelatih: string;
  noPelatih: string;
  tandingClassId: string;
  seni: Record<string, string[]>;
};

function emptyState(): AthleteState {
  return {
    kontingen: "",
    pelatih: "",
    noPelatih: "",
    tandingClassId: "",
    seni: {},
  };
}

function remaining(quota: number | null, used: number): string {
  return quota == null ? "Tanpa batas" : String(Math.max(quota - used, 0));
}

function stateFromPayload(payload: AthleteSelection[] | undefined): {
  ids: string[];
  details: Record<string, AthleteState>;
} {
  const ids: string[] = [];
  const details: Record<string, AthleteState> = {};

  for (const selection of payload ?? []) {
    ids.push(selection.athleteId);
    const state = emptyState();
    state.kontingen = selection.kontingen ?? "";
    state.pelatih = selection.pelatih ?? "";
    state.noPelatih = selection.noPelatih ?? "";

    for (const entry of selection.entries) {
      if (entry.discipline === "tanding") {
        state.tandingClassId = entry.classId;
      } else {
        state.seni[entry.seniCategoryId] = entry.participantIds.filter(
          (id) => id !== selection.athleteId,
        );
      }
    }

    details[selection.athleteId] = state;
  }

  return { ids, details };
}

export function Wizard({
  eventSlug,
  eventName,
  feePerEntry,
  seniMode,
  athletes,
  classes,
  seniCategories,
  mode = "create",
  submissionId,
  submissionStatus,
  initialPayload,
  initialTeamName,
  recommendationLetterRequired = false,
  existingRecommendationLetter = false,
}: WizardProps) {
  const isEdit = mode === "edit";
  const initial = useMemo(
    () => stateFromPayload(initialPayload),
    [initialPayload],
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
  const [letterSelected, setLetterSelected] = useState(false);

  const selected = athletes.filter((athlete) =>
    selectedIds.includes(athlete.id),
  );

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
        kontingen: detail.kontingen || null,
        pelatih: detail.pelatih || null,
        noPelatih: detail.noPelatih || null,
        entries,
      };
    });
  }, [selected, details]);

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

  const canSubmit =
    payload.length > 0 &&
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
              Membantu penyelenggara membedakan tim dari kontingen yang sama.
            </span>
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            {athletes.map((athlete) => (
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                  selectedIds.includes(athlete.id)
                    ? "border-primary/60 bg-primary-soft"
                    : "border-border bg-surface-2"
                }`}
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
          {selected.map((athlete) => {
            const detail = details[athlete.id] ?? emptyState();
            const athleteClasses = classes.filter(
              (item) => item.jenkel === athlete.jenkel,
            );
            const athleteSeni = seniCategories.filter(
              (item) => item.jenkel === athlete.jenkel,
            );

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

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-foreground">
                    <span className="block font-medium">Kontingen</span>
                    <input
                      className={inputClasses}
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          kontingen: event.target.value,
                        })
                      }
                      value={detail.kontingen}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-foreground">
                    <span className="block font-medium">Pelatih</span>
                    <input
                      className={inputClasses}
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          pelatih: event.target.value,
                        })
                      }
                      value={detail.pelatih}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-foreground">
                    <span className="block font-medium">No. pelatih</span>
                    <input
                      autoComplete="tel"
                      className={inputClasses}
                      inputMode="tel"
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          noPelatih: event.target.value,
                        })
                      }
                      value={detail.noPelatih}
                    />
                  </label>
                </div>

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
                        {sportClass.ageCategory} · {sportClass.name} (sisa{" "}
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
                            {category.kategoriSeni} (tim {category.teamSize},
                            sisa {remaining(category.quota, category.used)})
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
          {isEdit && submissionId ? (
            <input name="submission_id" type="hidden" value={submissionId} />
          ) : null}

          <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Tinjau pendaftaran</h2>
            <p className="text-sm text-muted">{eventName}</p>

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
                      <p className="text-xs text-muted">
                        Kontingen: {selection.kontingen || "-"} · Pelatih:{" "}
                        {selection.pelatih || "-"}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-xs text-muted">
                        {selection.entries.map((entry, index) => {
                          if (entry.discipline === "tanding") {
                            const sportClass = classes.find(
                              (item) => item.id === entry.classId,
                            );
                            return (
                              <li key={index}>
                                Tanding: {sportClass?.ageCategory} ·{" "}
                                {sportClass?.name}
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

          <ActionBar>
            <div className="flex flex-wrap items-center gap-3">
              <button
                className={subtleButtonClass}
                onClick={() => {
                  setStep(2);
                  setLetterSelected(false);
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
