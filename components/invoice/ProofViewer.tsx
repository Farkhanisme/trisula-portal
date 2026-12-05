type ProofViewerProps = {
  fileId: string;
  mime: string | null;
};

export function ProofViewer({ fileId, mime }: ProofViewerProps) {
  const isImage = mime?.startsWith("image/") ?? false;

  return (
    <div className="space-y-2 rounded-xl border border-border bg-surface-2 p-3">
      <p className="text-xs font-medium text-muted">Bukti pembayaran</p>
      {isImage ? (
        <img
          alt="Bukti pembayaran"
          className="max-h-64 rounded-lg border border-border object-contain"
          src={`/api/files/${fileId}`}
        />
      ) : (
        <object
          className="h-64 w-full rounded-lg border border-border"
          data={`/api/files/${fileId}`}
          type={mime ?? "application/pdf"}
        >
          <a
            className="text-sm text-primary-text underline-offset-4 hover:underline"
            href={`/api/files/${fileId}`}
          >
            Buka bukti pembayaran
          </a>
        </object>
      )}
      <a
        className="inline-block text-xs text-primary-text underline-offset-4 hover:underline"
        href={`/api/files/${fileId}`}
        rel="noreferrer"
        target="_blank"
      >
        Buka di tab baru
      </a>
    </div>
  );
}