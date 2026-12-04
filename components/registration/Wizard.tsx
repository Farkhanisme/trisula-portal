"use client";

import { useActionState, useMemo, useState } from "react";
import {
  editSubmissionFormAction,
  submitRegistrationFormAction,
  type RegistrationActionState,
} from "@/actions/registrations";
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

  const inputClass =
    "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400";
  const buttonClass =
    "rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60";
  const subtleButtonClass =
    "rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-500";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 text-xs">
        {[1, 2, 3].map((value) => (
          <span
            className={`rounded-full border px-3 py-1 ${
              step === value
                ? "border-amber-400 bg-amber-400/10 text-amber-200"
                : "border-slate-700 text-slate-400"
            }`}
            key={value}
          >
            {value === 1
              ? "1. Atlet"
              : value === 2
                ? "2. Kategori"
                : "3. Tinjau"}
          </span>
        ))}
      </div>

      {state?.error ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
          {state.error}
        </p>
      ) : null}

      {step === 1 ? (
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
          <h2 className="text-lg font-semibold">Pilih atlet</h2>
          <p className="text-sm text-slate-400">
            Pilih satu atau beberapa atlet dari akun Anda.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {athletes.map((athlete) => (
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${
                  selectedIds.includes(athlete.id)
                    ? "border-amber-400/60 bg-amber-400/10"
                    : "border-slate-800 bg-slate-950/50"
                }`}
                key={athlete.id}
              >
                <input
                  checked={selectedIds.includes(athlete.id)}
                  onChange={() => toggleAthlete(athlete.id)}
                  type="checkbox"
                />
                <span>
                  <span className="block font-medium text-slate-100">
                    {athlete.nama}
                  </span>
                  <span className="text-xs text-slate-400">
                    {athlete.jenkel}
                  </span>
                </span>
              </label>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              className={buttonClass}
              disabled={selectedIds.length === 0}
              onClick={() => setStep(2)}
              type="button"
            >
              Lanjut pilih kategori
            </button>
          </div>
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
              <div
                className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5"
                key={athlete.id}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold">{athlete.nama}</h2>
                  <span className="text-xs text-slate-400">
                    {athlete.jenkel}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="space-y-1 text-xs text-slate-300">
                    <span className="block font-medium">Kontingen</span>
                    <input
                      className={inputClass}
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          kontingen: event.target.value,
                        })
                      }
                      value={detail.kontingen}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-slate-300">
                    <span className="block font-medium">Pelatih</span>
                    <input
                      className={inputClass}
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          pelatih: event.target.value,
                        })
                      }
                      value={detail.pelatih}
                    />
                  </label>
                  <label className="space-y-1 text-xs text-slate-300">
                    <span className="block font-medium">No. pelatih</span>
                    <input
                      className={inputClass}
                      onChange={(event) =>
                        patchDetail(athlete.id, {
                          noPelatih: event.target.value,
                        })
                      }
                      value={detail.noPelatih}
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">
                    Kelas tanding (maksimal satu)
                  </span>
                  <select
                    className={inputClass}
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
                  <p className="text-xs font-medium text-slate-300">
                    Kategori seni{" "}
                    {seniMode === "single"
                      ? "(maksimal satu total)"
                      : "(maksimal satu per kategori)"}
                  </p>
                  {athleteSeni.length === 0 ? (
                    <p className="text-xs text-slate-500">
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
                          className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3"
                          key={category.id}
                        >
                          <label className="flex items-center gap-2 text-sm text-slate-200">
                            <input
                              checked={checked}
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
                              <p className="text-xs text-slate-400">
                                Pilih {category.teamSize - 1} anggota lain:
                              </p>
                              {others.map((member) => (
                                <label
                                  className="flex items-center gap-2 text-xs text-slate-300"
                                  key={member.id}
                                >
                                  <input
                                    checked={(
                                      detail.seni[category.id] ?? []
                                    ).includes(member.id)}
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
            );
          })}

          <div className="flex justify-between">
            <button
              className={subtleButtonClass}
              onClick={() => setStep(1)}
              type="button"
            >
              Kembali
            </button>
            <button
              className={buttonClass}
              onClick={() => setStep(3)}
              type="button"
            >
              Lanjut tinjau
            </button>
          </div>
        </section>
      ) : null}

      {step === 3 ? (
        <form action={formAction} className="space-y-4">
          <input name="event_slug" type="hidden" value={eventSlug} />
          <input name="payload" type="hidden" value={JSON.stringify(payload)} />
          {isEdit && submissionId ? (
            <input name="submission_id" type="hidden" value={submissionId} />
          ) : null}

          <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
            <h2 className="text-lg font-semibold">Tinjau pendaftaran</h2>
            <p className="text-sm text-slate-400">{eventName}</p>

            {payload.length === 0 ? (
              <p className="text-sm text-red-200">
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
                      className="rounded-xl border border-slate-800 bg-slate-950/40 p-3 text-sm"
                      key={selection.athleteId}
                    >
                      <p className="font-medium text-slate-100">
                        {athlete?.nama}
                      </p>
                      <p className="text-xs text-slate-400">
                        Kontingen: {selection.kontingen || "-"} · Pelatih:{" "}
                        {selection.pelatih || "-"}
                      </p>
                      <ul className="mt-1 space-y-0.5 text-xs text-slate-300">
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
                          <li className="text-red-300">
                            Belum ada kategori dipilih.
                          </li>
                        ) : null}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-lg font-semibold text-amber-200">
              Total biaya: Rp {total.toLocaleString("id-ID")}
            </p>
          </section>

          <div className="flex flex-wrap justify-between gap-2">
            <button
              className={subtleButtonClass}
              onClick={() => setStep(2)}
              type="button"
            >
              Kembali
            </button>
            <div className="flex flex-wrap gap-2">
              {isEdit && submissionStatus !== "draft" ? (
                <button
                  className={buttonClass}
                  disabled={pending || payload.length === 0}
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
                    className={buttonClass}
                    disabled={pending || payload.length === 0}
                    name="intent"
                    type="submit"
                    value="submit"
                  >
                    {pending ? "Memproses…" : "Ajukan pendaftaran"}
                  </button>
                </>
              )}
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}