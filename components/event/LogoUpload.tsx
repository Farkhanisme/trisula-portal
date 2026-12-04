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
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
      <h2 className="text-lg font-semibold">Logo event</h2>
      <div className="flex flex-wrap items-center gap-4">
        {logoFileId ? (
          <img
            alt="Logo event"
            className="h-20 w-20 rounded-xl border border-slate-700 object-contain"
            src={`/api/files/${logoFileId}`}
          />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-slate-700 text-xs text-slate-500">
            Belum ada
          </div>
        )}

        {disabled ? null : (
          <form
            action={`/org/event/${eventId}/logo`}
            className="flex flex-wrap items-center gap-2"
            encType="multipart/form-data"
            method="post"
          >
            <input
              accept="image/jpeg,image/png,image/webp"
              className="text-sm text-slate-300 file:mr-3 file:rounded-full file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-sm file:text-slate-200"
              name="logo"
              required
              type="file"
            />
            <button
              className="rounded-full border border-amber-400/50 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/10"
              type="submit"
            >
              Unggah logo
            </button>
          </form>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Maksimal 2 MB, format JPEG, PNG, atau WebP. Logo dipakai pada halaman
        publik dan paket ekspor.
      </p>
    </section>
  );
}