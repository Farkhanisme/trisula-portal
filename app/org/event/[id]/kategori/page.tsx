import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  createAgeCategoryAction,
  createSeniCategoryAction,
  createTandingClassAction,
  deactivateAgeCategoryAction,
  setSeniModeAction,
  updateAgeCategoryAction,
  updateSeniCategoryAction,
  updateTandingClassAction,
} from "@/actions/config";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
} from "@/lib/db/schema";

const ERROR_MESSAGES: Record<string, string> = {
  frozen: "Konfigurasi sudah dibekukan; rename dan seni_mode tidak bisa diubah.",
  duplikat: "Kombinasi kategori seni sudah ada.",
  validasi: "Konfigurasi tidak valid. Periksa isian.",
  akses: "Anda tidak berhak mengubah konfigurasi event ini.",
  gagal: "Perubahan konfigurasi gagal. Coba lagi.",
};

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-60";
const buttonClass =
  "rounded-full bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-300";
const subtleButtonClass =
  "rounded-full border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800";

export default async function EventConfigPage({
  params,
  searchParams,
}: PageProps) {
  const { id } = await params;
  const context = await requireOrganizerMember(id, `/org/event/${id}/kategori`);
  const query = await searchParams;
  const message = first(query.saved)
    ? "Konfigurasi berhasil disimpan."
    : ERROR_MESSAGES[first(query.error) ?? ""];

  const db = getDb();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) {
    redirect("/org/event");
  }

  const [ageCategories, tandingClasses, seniCategories] = await Promise.all([
    db
      .select()
      .from(event_age_categories)
      .where(eq(event_age_categories.event_id, id))
      .orderBy(asc(event_age_categories.order_index)),
    db
      .select()
      .from(event_tanding_classes)
      .where(eq(event_tanding_classes.event_id, id)),
    db
      .select()
      .from(event_seni_categories)
      .where(eq(event_seni_categories.event_id, id)),
  ]);

  const readOnly = context.isSupport;
  const activeCategories = ageCategories.filter((row) => row.is_active === 1);
  const categoryName = new Map(ageCategories.map((row) => [row.id, row.name]));

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <div className="space-y-2">
        <Link
          className="text-sm text-amber-300 underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">
          Kategori &amp; biaya
        </h1>
        <p className="text-slate-400">{event.name}</p>
      </div>

      {message ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            first(query.saved)
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              : "border-red-500/30 bg-red-500/10 text-red-200"
          }`}
        >
          {message}
        </p>
      ) : null}

      {readOnly ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Sesi dukungan baca-saja: perubahan konfigurasi dinonaktifkan.
        </p>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Mode seni</h2>
        <p className="text-sm text-slate-400">
          Single: maksimal satu entri seni per atlet. Multiple: satu per
          kategori. Tidak bisa diubah setelah pengajuan pertama.
        </p>
        {readOnly ? (
          <p className="text-sm text-slate-300">{event.seni_mode}</p>
        ) : (
          <form action={setSeniModeAction} className="flex items-end gap-2">
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">seni_mode</span>
              <select
                className={inputClass}
                defaultValue={event.seni_mode}
                name="seni_mode"
              >
                <option value="single">single</option>
                <option value="multiple">multiple</option>
              </select>
            </label>
            <button className={buttonClass} type="submit">
              Simpan mode
            </button>
          </form>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Kategori usia</h2>
        <div className="space-y-2">
          {ageCategories.length === 0 ? (
            <p className="text-sm text-slate-400">Belum ada kategori usia.</p>
          ) : (
            ageCategories.map((category) => (
              <div
                className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3"
                key={category.id}
              >
                <form
                  action={updateAgeCategoryAction}
                  className="flex flex-wrap items-end gap-2"
                >
                  <input name="event_id" type="hidden" value={id} />
                  <input name="category_id" type="hidden" value={category.id} />
                  <label className="space-y-1 text-xs text-slate-300">
                    <span className="block font-medium">Nama</span>
                    <input
                      className={inputClass}
                      defaultValue={category.name}
                      disabled={readOnly}
                      name="name"
                    />
                  </label>
                  <label className="w-24 space-y-1 text-xs text-slate-300">
                    <span className="block font-medium">Urutan</span>
                    <input
                      className={inputClass}
                      defaultValue={category.order_index}
                      disabled={readOnly}
                      name="order_index"
                      type="number"
                    />
                  </label>
                  {!readOnly ? (
                    <button className={subtleButtonClass} type="submit">
                      Simpan
                    </button>
                  ) : null}
                </form>
                <span
                  className={`rounded-full border px-2 py-1 text-xs ${
                    category.is_active === 1
                      ? "border-emerald-500/30 text-emerald-200"
                      : "border-slate-700 text-slate-500"
                  }`}
                >
                  {category.is_active === 1 ? "aktif" : "nonaktif"}
                </span>
                {!readOnly && category.is_active === 1 ? (
                  <form action={deactivateAgeCategoryAction}>
                    <input name="event_id" type="hidden" value={id} />
                    <input name="category_id" type="hidden" value={category.id} />
                    <button className={subtleButtonClass} type="submit">
                      Nonaktifkan
                    </button>
                  </form>
                ) : null}
              </div>
            ))
          )}
        </div>

        {!readOnly ? (
          <form
            action={createAgeCategoryAction}
            className="flex flex-wrap items-end gap-2 border-t border-slate-800 pt-4"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Nama kategori baru</span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="w-24 space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Urutan</span>
              <input className={inputClass} name="order_index" type="number" />
            </label>
            <button className={buttonClass} type="submit">
              Tambah kategori
            </button>
          </form>
        ) : null}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Kelas tanding</h2>
        {tandingClasses.length === 0 ? (
          <p className="text-sm text-slate-400">Belum ada kelas tanding.</p>
        ) : (
          <div className="space-y-2">
            {tandingClasses.map((row) => (
              <form
                action={updateTandingClassAction}
                className="grid items-end gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3 sm:grid-cols-6"
                key={row.id}
              >
                <input name="event_id" type="hidden" value={id} />
                <input name="class_id" type="hidden" value={row.id} />
                <label className="space-y-1 text-xs text-slate-300 sm:col-span-2">
                  <span className="block font-medium">
                    {categoryName.get(row.age_category_id) ?? "Kategori"} ·{" "}
                    {row.jenkel}
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.name}
                    disabled={readOnly}
                    name="name"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Fee override</span>
                  <input
                    className={inputClass}
                    defaultValue={row.fee_override ?? ""}
                    disabled={readOnly}
                    name="fee_override"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Kuota</span>
                  <input
                    className={inputClass}
                    defaultValue={row.quota ?? ""}
                    disabled={readOnly}
                    name="quota"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Status</span>
                  <select
                    className={inputClass}
                    defaultValue={String(row.is_active)}
                    disabled={readOnly}
                    name="is_active"
                  >
                    <option value="1">aktif</option>
                    <option value="0">nonaktif</option>
                  </select>
                </label>
                {!readOnly ? (
                  <button className={subtleButtonClass} type="submit">
                    Simpan
                  </button>
                ) : null}
              </form>
            ))}
          </div>
        )}

        {!readOnly ? (
          <form
            action={createTandingClassAction}
            className="grid items-end gap-2 border-t border-slate-800 pt-4 sm:grid-cols-6"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Kategori usia</span>
              <select className={inputClass} name="age_category_id" required>
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Jenkel</span>
              <select className={inputClass} name="jenkel">
                <option value="Putra">Putra</option>
                <option value="Putri">Putri</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-slate-300 sm:col-span-2">
              <span className="block font-medium">Nama kelas</span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Fee override</span>
              <input className={inputClass} name="fee_override" type="number" />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Kuota</span>
              <input className={inputClass} name="quota" type="number" />
            </label>
            <button className={buttonClass} type="submit">
              Tambah kelas
            </button>
          </form>
        ) : null}
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/40 p-5">
        <h2 className="text-lg font-semibold">Kategori seni</h2>
        {seniCategories.length === 0 ? (
          <p className="text-sm text-slate-400">Belum ada kategori seni.</p>
        ) : (
          <div className="space-y-2">
            {seniCategories.map((row) => (
              <form
                action={updateSeniCategoryAction}
                className="grid items-end gap-2 rounded-xl border border-slate-800 bg-slate-950/50 p-3 sm:grid-cols-6"
                key={row.id}
              >
                <input name="event_id" type="hidden" value={id} />
                <input name="category_id" type="hidden" value={row.id} />
                <label className="space-y-1 text-xs text-slate-300 sm:col-span-2">
                  <span className="block font-medium">
                    {categoryName.get(row.age_category_id) ?? "Kategori"} ·{" "}
                    {row.jenkel} · {row.kategori_seni}
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.name}
                    disabled={readOnly}
                    name="name"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Fee override</span>
                  <input
                    className={inputClass}
                    defaultValue={row.fee_override ?? ""}
                    disabled={readOnly}
                    name="fee_override"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Kuota</span>
                  <input
                    className={inputClass}
                    defaultValue={row.quota ?? ""}
                    disabled={readOnly}
                    name="quota"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-slate-300">
                  <span className="block font-medium">Status</span>
                  <select
                    className={inputClass}
                    defaultValue={String(row.is_active)}
                    disabled={readOnly}
                    name="is_active"
                  >
                    <option value="1">aktif</option>
                    <option value="0">nonaktif</option>
                  </select>
                </label>
                {!readOnly ? (
                  <button className={subtleButtonClass} type="submit">
                    Simpan
                  </button>
                ) : null}
              </form>
            ))}
          </div>
        )}

        {!readOnly ? (
          <form
            action={createSeniCategoryAction}
            className="grid items-end gap-2 border-t border-slate-800 pt-4 sm:grid-cols-6"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Kategori usia</span>
              <select className={inputClass} name="age_category_id" required>
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Jenkel</span>
              <select className={inputClass} name="jenkel">
                <option value="Putra">Putra</option>
                <option value="Putri">Putri</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Nama tampilan</span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Kategori seni</span>
              <input
                className={inputClass}
                defaultValue="TUNGGAL"
                name="kategori_seni"
                required
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Team size</span>
              <input
                className={inputClass}
                defaultValue={1}
                name="team_size"
                type="number"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Fee override</span>
              <input className={inputClass} name="fee_override" type="number" />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span className="block font-medium">Kuota</span>
              <input className={inputClass} name="quota" type="number" />
            </label>
            <button className={buttonClass} type="submit">
              Tambah kategori seni
            </button>
          </form>
        ) : null}
      </section>
    </main>
  );
}