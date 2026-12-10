import { describe, expect, test } from "bun:test";
import { stateFromPayload } from "../../lib/registration/wizard-state";

const payload = [
  {
    athleteId: "a1",
    entries: [
      { discipline: "tanding" as const, classId: "c1" },
      {
        discipline: "seni" as const,
        seniCategoryId: "s1",
        participantIds: ["a1"],
      },
    ],
  },
];

describe("stateFromPayload", () => {
  test("open mempertahankan semua entri", () => {
    const state = stateFromPayload(payload, "open");
    expect(state.trimmed).toBe(false);
    expect(state.details.a1.tandingClassId).toBe("c1");
    expect(state.details.a1.seni).toEqual({ s1: [] });
  });

  test("single_entry mempertahankan entri pertama dan menandai trimmed", () => {
    const state = stateFromPayload(payload, "single_entry");
    expect(state.trimmed).toBe(true);
    expect(state.details.a1.tandingClassId).toBe("c1");
    expect(state.details.a1.seni).toEqual({});
  });

  test("anggota tim murni tetap terpilih dengan entri kosong", () => {
    const state = stateFromPayload(
      [
        {
          athleteId: "a1",
          entries: [
            {
              discipline: "seni",
              seniCategoryId: "s2",
              participantIds: ["a1", "a2"],
            },
          ],
        },
        { athleteId: "a2", entries: [] },
      ],
      "single_entry",
    );
    expect(state.ids).toEqual(["a1", "a2"]);
    expect(state.details.a2.seni).toEqual({});
  });
});
