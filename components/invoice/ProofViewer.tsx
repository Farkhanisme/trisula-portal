type ProofViewerProps = {
  fileId: string;
  mime: string | null;
};

export function ProofViewer({ fileId, mime }: ProofViewerProps) {
  const isImage = mime?.startsWith("image/") ?? false;

  return (
    <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
      <p className="text-xs font-medium text-slate-300">Bukti pembayaran</p>
      {isImage ? (
        <img
          alt="Bukti pembayaran"
          className="max-h-64 rounded-lg border border-slate-800 object-contain"
          src={`/api/files/${fileId}`}
        />
      ) : (
        <object
          className="h-64 w-full rounded-lg border border-slate-800"
          data={`/api/files/${fileId}`}
          type={mime ?? "application/pdf"}
        >
          <a
            className="text-sm text-amber-300 underline-offset-4 hover:underline"
            href={`/api/files/${fileId}`}
          >
            Buka bukti pembayaran
          </a>
        </object>
      )}
      <a
        className="inline-block text-xs text-amber-300 underline-offset-4 hover:underline"
        href={`/api/files/${fileId}`}
        rel="noreferrer"
        target="_blank"
      >
        Buka di tab baru
      </a>
    </div>
  );
}