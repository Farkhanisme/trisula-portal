import { correctEntryAction } from "@/actions/verification";
import { buttonClasses } from "@/components/ui";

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
    <details className="mt-2 rounded-xl border border-border bg-surface-2 p-3">
      <summary className="cursor-pointer text-xs font-medium text-primary-text">
        Koreksi kategori
      </summary>
      <form
        action={correctEntryAction}
        className="mt-2 flex flex-wrap items-end gap-2"
      >
        <input name="event_id" type="hidden" value={eventId} />
        <input name="submission_id" type="hidden" value={submissionId} />
        <input name="entry_id" type="hidden" value={entryId} />
        <label className="w-full space-y-1 text-xs text-muted sm:w-auto">
          <span className="block font-medium text-foreground">
            Kategori baru
          </span>
          <select
            className="min-h-11 w-full rounded-[10px] border border-border bg-surface px-2 py-1.5 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:w-auto sm:text-sm"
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
          className={buttonClasses({
            variant: "secondary",
            size: "sm",
          })}
          type="submit"
        >
          Koreksi
        </button>
      </form>
    </details>
  );
}
