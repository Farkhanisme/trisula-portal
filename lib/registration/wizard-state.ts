import type { AthleteSelection } from "./submit";
import type { RegistrationScope } from "./scope";

export type AthleteState = {
  kontingen: string;
  pelatih: string;
  noPelatih: string;
  tandingClassId: string;
  seni: Record<string, string[]>;
};

export function emptyState(): AthleteState {
  return {
    kontingen: "",
    pelatih: "",
    noPelatih: "",
    tandingClassId: "",
    seni: {},
  };
}

export function stateFromPayload(
  payload: AthleteSelection[] | undefined,
  scope: RegistrationScope,
): {
  ids: string[];
  details: Record<string, AthleteState>;
  trimmed: boolean;
} {
  const ids: string[] = [];
  const details: Record<string, AthleteState> = {};
  let trimmed = false;

  for (const selection of payload ?? []) {
    ids.push(selection.athleteId);
    const state = emptyState();
    state.kontingen = selection.kontingen ?? "";
    state.pelatih = selection.pelatih ?? "";
    state.noPelatih = selection.noPelatih ?? "";

    const entries =
      scope === "single_entry"
        ? selection.entries.slice(0, 1)
        : selection.entries;
    if (entries.length !== selection.entries.length) trimmed = true;

    for (const entry of entries) {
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

  return { ids, details, trimmed };
}
