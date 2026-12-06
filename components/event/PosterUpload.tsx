import { buttonClasses } from "@/components/ui";

type PosterUploadProps = {
  eventId: string;
  posterFileId: string | null;
  disabled?: boolean;
};

export function PosterUpload({
  eventId,
  posterFileId,
  disabled = false,
}: PosterUploadProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold text-foreground">Poster event</h2>
      <div className="flex flex-wrap items-center gap-4">
        {posterFileId ? (
          <img
            alt="Poster event"
            className="aspect-[3/4] w-40 rounded-xl border border-border object-cover"
            src={`/api/files/${posterFileId}`}
          />
        ) : (
          <div className="flex aspect-[3/4] w-40 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted">
            Belum ada
          </div>
        )}

        {disabled ? null : (
          <form
            action={`/org/event/${eventId}/poster`}
            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
            encType="multipart/form-data"
            method="post"
          >
            <input
              accept="image/jpeg,image/png,image/webp"
              className="w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-foreground sm:w-auto"
              name="poster"
              required
              type="file"
            />
            <button
              className={buttonClasses({ variant: "secondary" })}
              type="submit"
            >
              Unggah poster
            </button>
          </form>
        )}
      </div>
      <p className="text-xs text-muted">
        Maksimal 4 MB, format JPEG, PNG, atau WebP. Poster tampil besar di
        halaman publik event.
      </p>
    </section>
  );
}
