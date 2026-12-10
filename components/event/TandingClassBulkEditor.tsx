"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createTandingClassesBulkAction } from "@/actions/config";
import { Alert, Button } from "@/components/ui";
import { parseTandingClassText } from "@/lib/validation/tanding-class-import";

type Target = "Putra" | "Putri" | "Keduanya";

type EditorRow = {
  key: string;
  name: string;
  weightMin: string;
  weightMax: string;
  fee: string;
  quota: string;
  putra: boolean;
  putri: boolean;
  occurrences: number;
};

type Props = {
  eventId: string;
  ageCategories: { id: string; name: string }[];
  existingClasses: { ageCategoryId: string; jenkel: string; name: string }[];
  disabled?: boolean;
};

const inputClass =
  "min-h-10 w-full rounded-[10px] border border-border bg-surface px-2 py-1 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm";

function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

function duplicateKey(jenkel: string, name: string): string {
  return `${jenkel}|${normalizeName(name).toLowerCase()}`;
}

function genderFlags(target: Target): { putra: boolean; putri: boolean } {
  if (target === "Putra") return { putra: true, putri: false };
  if (target === "Putri") return { putra: false, putri: true };
  return { putra: true, putri: true };
}

function parseNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function rowIssues(row: EditorRow): string[] {
  const issues: string[] = [];
  if (!normalizeName(row.name)) issues.push("Nama kelas wajib diisi");

  const hasMin = row.weightMin.trim() !== "";
  const hasMax = row.weightMax.trim() !== "";
  if (hasMin !== hasMax) {
    issues.push("Berat min dan max harus diisi berpasangan");
  } else if (hasMin && hasMax) {
    const min = parseNumber(row.weightMin);
    const max = parseNumber(row.weightMax);
    if (min == null || max == null || min <= 0 || max <= 0) {
      issues.push("Berat harus bilangan bulat positif");
    } else if (min >= max) {
      issues.push("Berat minimum harus lebih kecil dari maksimum");
    }
  }

  for (const value of [row.fee, row.quota]) {
    if (value.trim() === "") continue;
    const parsed = parseNumber(value);
    if (parsed == null || parsed < 0) {
      issues.push("Fee dan kuota harus bilangan bulat tidak negatif");
      break;
    }
  }

  if (!row.putra && !row.putri) issues.push("Pilih minimal satu jenkel");

  return issues;
}

export function TandingClassBulkEditor({
  eventId,
  ageCategories,
  existingClasses,
  disabled = false,
}: Props) {
  const router = useRouter();
  const [ageCategoryId, setAgeCategoryId] = useState(
    ageCategories[0]?.id ?? "",
  );
  const [target, setTarget] = useState<Target>("Keduanya");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<EditorRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<
    { tone: "success" | "danger" | "info"; text: string } | null
  >(null);

  const existingKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of existingClasses) {
      if (item.ageCategoryId === ageCategoryId) {
        keys.add(duplicateKey(item.jenkel, item.name));
      }
    }
    return keys;
  }, [ageCategoryId, existingClasses]);

  const rowState = useMemo(() => {
    const seen = new Set<string>();
    let count = 0;
    const states = rows.map((row) => {
      const issues = rowIssues(row);
      const dupPutra =
        row.putra && existingKeys.has(duplicateKey("Putra", row.name));
      const dupPutri =
        row.putri && existingKeys.has(duplicateKey("Putri", row.name));

      if (issues.length === 0) {
        for (const [jenkel, checked, duplicate] of [
          ["Putra", row.putra, dupPutra],
          ["Putri", row.putri, dupPutri],
        ] as const) {
          if (!checked || duplicate) continue;
          const key = duplicateKey(jenkel, row.name);
          if (seen.has(key)) continue;
          seen.add(key);
          count += 1;
        }
      }

      return { issues, dupPutra, dupPutri };
    });

    return { states, count };
  }, [existingKeys, rows]);

  function handleParse() {
    if (!ageCategoryId) {
      setMessage({ tone: "danger", text: "Pilih kategori usia terlebih dahulu." });
      return;
    }

    const parsed = parseTandingClassText(text);
    if (parsed.length === 0) {
      setMessage({
        tone: "danger",
        text: "Tidak ada kelas yang dikenali. Pastikan formatnya seperti “Kelas A (24-26 Kg)”.",
      });
      return;
    }

    const flags = genderFlags(target);
    setRows(
      parsed.map((item) => ({
        key: item.key,
        name: item.name,
        weightMin: String(item.weightMin),
        weightMax: String(item.weightMax),
        fee: "",
        quota: "",
        occurrences: item.occurrences,
        ...flags,
      })),
    );
    setMessage({
      tone: "info",
      text: `${parsed.length} kelas ditemukan. Periksa tabel sebelum menyimpan.`,
    });
  }

  function handleAddRow() {
    const flags = genderFlags(target);
    setRows((current) => [
      ...current,
      {
        key: `manual-${Date.now()}-${current.length}`,
        name: "",
        weightMin: "",
        weightMax: "",
        fee: "",
        quota: "",
        occurrences: 1,
        ...flags,
      },
    ]);
  }

  function updateRow(key: string, patch: Partial<EditorRow>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function removeRow(key: string) {
    setRows((current) => current.filter((row) => row.key !== key));
  }

  async function handleSave() {
    if (!ageCategoryId) {
      setMessage({ tone: "danger", text: "Pilih kategori usia terlebih dahulu." });
      return;
    }
    if (rowState.count === 0) {
      setMessage({
        tone: "danger",
        text: "Tidak ada kelas baru yang bisa disimpan. Periksa tanda merah pada tabel.",
      });
      return;
    }
    if (rowState.count > 200) {
      setMessage({
        tone: "danger",
        text: "Maksimal 200 kelas per simpan. Kurangi baris atau bagi menjadi beberapa kali simpan.",
      });
      return;
    }

    const payload = [];
    const seenPayload = new Set<string>();
    for (const [index, row] of rows.entries()) {
      const state = rowState.states[index];
      if (state.issues.length > 0) continue;
      for (const [jenkel, checked, duplicate] of [
        ["Putra", row.putra, state.dupPutra],
        ["Putri", row.putri, state.dupPutri],
      ] as const) {
        if (!checked || duplicate) continue;
        const key = duplicateKey(jenkel, row.name);
        if (seenPayload.has(key)) continue;
        seenPayload.add(key);
        payload.push({
          name: normalizeName(row.name),
          jenkel,
          weightMin: parseNumber(row.weightMin),
          weightMax: parseNumber(row.weightMax),
          feeOverride: parseNumber(row.fee),
          quota: parseNumber(row.quota),
        });
      }
    }

    setBusy(true);
    setMessage(null);
    try {
      const result = await createTandingClassesBulkAction({
        eventId,
        ageCategoryId,
        rows: payload,
      });
      if (!result.ok) {
        setMessage({ tone: "danger", text: result.message });
        return;
      }

      const remaining = rows.filter(
        (_, index) => rowState.states[index].issues.length > 0,
      );
      setRows(remaining);
      if (remaining.length === 0) setText("");
      setMessage({
        tone: "success",
        text: `${result.created} kelas ditambahkan, ${result.skipped} dilewati.${
          remaining.length > 0
            ? ` ${remaining.length} baris bermasalah belum disimpan.`
            : ""
        }`,
      });
      router.refresh();
    } catch {
      setMessage({
        tone: "danger",
        text: "Gagal menyimpan kelas. Coba lagi.",
      });
    } finally {
      setBusy(false);
    }
  }

  if (ageCategories.length === 0) {
    return (
      <p className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-muted">
        Tambahkan kategori usia terlebih dahulu sebelum menambah kelas.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-4">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-foreground">
          Tambah banyak kelas
        </h3>
        <p className="text-xs text-muted">
          Tempel tabel dari Excel, Word, atau PDF, atau tambahkan baris manual.
          Baris duplikat akan dilewati.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Kategori usia
          </span>
          <select
            aria-label="Kategori usia import"
            className={inputClass}
            disabled={disabled || busy}
            onChange={(event) => setAgeCategoryId(event.target.value)}
            value={ageCategoryId}
          >
            {ageCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs text-muted">
          <span className="block font-medium text-foreground">
            Berlaku untuk
          </span>
          <select
            aria-label="Target jenkel import"
            className={inputClass}
            disabled={disabled || busy}
            onChange={(event) => setTarget(event.target.value as Target)}
            value={target}
          >
            <option value="Keduanya">Putra &amp; Putri</option>
            <option value="Putra">Putra</option>
            <option value="Putri">Putri</option>
          </select>
        </label>
      </div>

      <label className="block space-y-1 text-xs text-muted">
        <span className="block font-medium text-foreground">
          Tempel daftar kelas
        </span>
        <textarea
          aria-label="Tempel daftar kelas"
          className={`${inputClass} min-h-28 font-mono`}
          disabled={disabled || busy}
          onChange={(event) => setText(event.target.value)}
          placeholder={"Under Kelas A (24-26 Kg)\nKelas A (26 – 28 Kg)\nKelas B (28 – 30 Kg)"}
          value={text}
        />
      </label>

      <div className="flex flex-wrap gap-2">
        <Button
          disabled={disabled || busy || !text.trim()}
          onClick={handleParse}
          size="sm"
          type="button"
        >
          Proses tempelan
        </Button>
        <Button
          disabled={disabled || busy}
          onClick={handleAddRow}
          size="sm"
          type="button"
          variant="secondary"
        >
          Tambah baris
        </Button>
      </div>

      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}

      {rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-1 py-1 font-medium">Nama</th>
                <th className="w-20 px-1 py-1 font-medium">Berat min</th>
                <th className="w-20 px-1 py-1 font-medium">Berat max</th>
                <th className="w-24 px-1 py-1 font-medium">Fee</th>
                <th className="w-24 px-1 py-1 font-medium">Kuota</th>
                <th className="w-28 px-1 py-1 font-medium">Jenkel</th>
                <th className="w-10 px-1 py-1" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const state = rowState.states[index];
                return (
                  <tr className="align-top" key={row.key}>
                    <td className="px-1 py-1">
                      <input
                        aria-label={`Nama kelas baris ${index + 1}`}
                        className={inputClass}
                        disabled={disabled || busy}
                        onChange={(event) =>
                          updateRow(row.key, { name: event.target.value })
                        }
                        value={row.name}
                      />
                      {state.dupPutra || state.dupPutri ? (
                        <p className="mt-1 text-xs text-warning-foreground">
                          Sudah ada untuk{" "}
                          {[
                            state.dupPutra ? "Putra" : null,
                            state.dupPutri ? "Putri" : null,
                          ]
                            .filter(Boolean)
                            .join(" & ")}{" "}
                          — dilewati
                        </p>
                      ) : null}
                      {row.occurrences === 1 ? (
                        <p className="mt-1 text-xs text-muted">
                          Ditemukan sekali — periksa kolom jenkel
                        </p>
                      ) : null}
                      {state.issues.length > 0 ? (
                        <p className="mt-1 text-xs text-danger-foreground">
                          {state.issues.join(" · ")}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-1 py-1">
                      <input
                        aria-label={`Berat minimum baris ${index + 1}`}
                        className={inputClass}
                        disabled={disabled || busy}
                        min={1}
                        onChange={(event) =>
                          updateRow(row.key, { weightMin: event.target.value })
                        }
                        type="number"
                        value={row.weightMin}
                      />
                    </td>
                    <td className="px-1 py-1">
                      <input
                        aria-label={`Berat maksimum baris ${index + 1}`}
                        className={inputClass}
                        disabled={disabled || busy}
                        min={1}
                        onChange={(event) =>
                          updateRow(row.key, { weightMax: event.target.value })
                        }
                        type="number"
                        value={row.weightMax}
                      />
                    </td>
                    <td className="px-1 py-1">
                      <input
                        aria-label={`Fee baris ${index + 1}`}
                        className={inputClass}
                        disabled={disabled || busy}
                        min={0}
                        onChange={(event) =>
                          updateRow(row.key, { fee: event.target.value })
                        }
                        type="number"
                        value={row.fee}
                      />
                    </td>
                    <td className="px-1 py-1">
                      <input
                        aria-label={`Kuota baris ${index + 1}`}
                        className={inputClass}
                        disabled={disabled || busy}
                        min={0}
                        onChange={(event) =>
                          updateRow(row.key, { quota: event.target.value })
                        }
                        type="number"
                        value={row.quota}
                      />
                    </td>
                    <td className="px-1 py-1">
                      <div className="flex flex-col gap-1 text-xs text-foreground">
                        <label className="flex items-center gap-1">
                          <input
                            checked={row.putra}
                            disabled={disabled || busy}
                            onChange={(event) =>
                              updateRow(row.key, { putra: event.target.checked })
                            }
                            type="checkbox"
                          />
                          Putra
                        </label>
                        <label className="flex items-center gap-1">
                          <input
                            checked={row.putri}
                            disabled={disabled || busy}
                            onChange={(event) =>
                              updateRow(row.key, { putri: event.target.checked })
                            }
                            type="checkbox"
                          />
                          Putri
                        </label>
                      </div>
                    </td>
                    <td className="px-1 py-1">
                      <button
                        aria-label={`Hapus baris ${index + 1}`}
                        className="rounded px-1 text-muted transition hover:text-danger-foreground disabled:opacity-50"
                        disabled={disabled || busy}
                        onClick={() => removeRow(row.key)}
                        type="button"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <Button disabled={disabled || busy} onClick={handleSave} size="sm">
          Simpan {rowState.count} kelas
        </Button>
      ) : null}
    </div>
  );
}
