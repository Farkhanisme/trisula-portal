import { correctEntryAction } from "@/actions/verification";

type CorrectEntryProps = {
  eventId: string;
  submissionId: string;
  entryId: string;
  currentId: string | null;
  options: Array<{ id: string; label: string }>;
};

export function CorrectEntry({
  eventId,
  submissionId,
  entryId,
  currentId,
  options,
}: CorrectEntryProps) {
  if (options.length === 0) {
    return null;
  }

  return (
    <details className="mt-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
      <summary className="cursor-pointer text-xs font-medium text-amber-300">
        Koreksi kategori
      </summary>
      <form
        action={correctEntryAction}
        className="mt-2 flex flex-wrap items-end gap-2"
      >
        <input name="event_id" type="hidden" value={eventId} />
        <input name="submission_id" type="hidden" value={submissionId} />
        <input name="entry_id" type="hidden" value={entryId} />
        <label className="space-y-1 text-xs text-slate-300">
          <span className="block font-medium">Kategori baru</span>
          <select
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400"
            defaultValue={currentId ?? ""}
            name="new_category_id"
          >
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="rounded-full border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/10"
          type="submit"
        >
          Koreksi
        </button>
      </form>
    </details>
  );
}