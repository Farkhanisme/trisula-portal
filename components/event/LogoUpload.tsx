import { buttonClasses } from "@/components/ui";

type LogoUploadProps = {
  eventId: string;
  logoFileId: string | null;
  disabled?: boolean;
};

export function LogoUpload({
  eventId,
  logoFileId,
  disabled = false,
}: LogoUploadProps) {
  return (
    <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
      <h2 className="text-lg font-semibold text-foreground">Logo event</h2>
      <div className="flex flex-wrap items-center gap-4">
        {logoFileId ? (
          <img
            alt="Logo event"
            className="h-20 w-20 rounded-xl border border-border object-contain"
            src={`/api/files/${logoFileId}`}
          />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted">
            Belum ada
          </div>
        )}

        {disabled ? null : (
          <form
            action={`/org/event/${eventId}/logo`}
            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
            encType="multipart/form-data"
            method="post"
          >
            <input
              accept="image/jpeg,image/png,image/webp"
              className="w-full text-sm text-muted file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-3 file:py-2 file:text-sm file:text-foreground sm:w-auto"
              name="logo"
              required
              type="file"
            />
            <button
              className={buttonClasses({ variant: "secondary" })}
              type="submit"
            >
              Unggah logo
            </button>
          </form>
        )}
      </div>
      <p className="text-xs text-muted">
        Maksimal 2 MB, format JPEG, PNG, atau WebP. Logo dipakai pada halaman
        publik dan paket ekspor.
      </p>
    </section>
  );
}
