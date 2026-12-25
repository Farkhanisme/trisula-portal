import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import {
  createAgeCategoryAction,
  createAgeCategoriesBulkAction,
  createSeniCategoryAction,
  createTandingClassAction,
  deactivateAgeCategoryAction,
  setRegistrationScopeAction,
  setSeniModeAction,
  updateAgeCategoryAction,
  updateSeniCategoryAction,
  updateTandingClassAction,
} from "@/actions/config";
import { Alert, Badge, Button, buttonClasses, PageContainer } from "@/components/ui";
import { TandingClassBulkEditor } from "@/components/event/TandingClassBulkEditor";
import { requireOrganizerMember } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import {
  event_age_categories,
  event_seni_categories,
  event_tanding_classes,
  events,
} from "@/lib/db/schema";
import { registrationScopeLabel } from "@/lib/registration/scope";
import { formatClassWeight } from "@/lib/format/weight";
import { isFrozen, isPoolEligibleAgeCategory } from "@/lib/validation/config";

const ERROR_MESSAGES: Record<string, string> = {
  frozen:
    "Konfigurasi sudah dibekukan; rename, seni_mode, dan cakupan pendaftaran tidak bisa diubah.",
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
  "min-h-11 w-full rounded-[10px] border border-border bg-surface px-2.5 py-1.5 text-base text-foreground transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-10 sm:text-sm";
const subtleButtonClass = buttonClasses({ variant: "secondary", size: "sm" });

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
  const frozen = await isFrozen(event, db);
  const locked = readOnly || frozen;
  const activeCategories = ageCategories.filter((row) => row.is_active === 1);
  const categoryName = new Map(ageCategories.map((row) => [row.id, row.name]));

  return (
    <PageContainer className="space-y-8" size="xwide">
      <div className="space-y-2">
        <Link
          className="text-sm text-primary-text underline-offset-4 hover:underline"
          href={`/org/event/${id}`}
        >
          ← Kembali ke event
        </Link>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Kategori &amp; biaya
        </h1>
        <p className="text-muted">{event.name}</p>
      </div>

      {message ? (
        <Alert tone={first(query.saved) ? "success" : "danger"}>{message}</Alert>
      ) : null}

      {readOnly ? (
        <Alert tone="warning">
          Sesi dukungan baca-saja: perubahan konfigurasi dinonaktifkan.
        </Alert>
      ) : null}

      {frozen && !readOnly ? (
        <Alert tone="info">
          Konfigurasi sudah dibekukan setelah pengajuan pertama. Mode seni dan
          cakupan pendaftaran hanya bisa dilihat.
        </Alert>
      ) : null}

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Mode seni</h2>
        <p className="text-sm text-muted">
          Single: maksimal satu entri seni per atlet. Multiple: satu per
          kategori. Tidak bisa diubah setelah pengajuan pertama.
        </p>
        {locked ? (
          <p className="text-sm text-muted">{event.seni_mode}</p>
        ) : (
          <form action={setSeniModeAction} className="flex items-end gap-2">
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                seni_mode
              </span>
              <select
                className={inputClass}
                defaultValue={event.seni_mode}
                name="seni_mode"
              >
                <option value="single">single</option>
                <option value="multiple">multiple</option>
              </select>
            </label>
            <Button size="sm" type="submit">
              Simpan mode
            </Button>
          </form>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">
          Cakupan pendaftaran
        </h2>
        <p className="text-sm text-muted">
          Bebas lintas kategori: atlet boleh ikut tanding dan seni sekaligus.
          Satu entri per atlet: atlet hanya boleh terdaftar di satu kelas tanding
          atau satu kategori seni. Tidak bisa diubah setelah pengajuan pertama.
        </p>
        {locked ? (
          <p className="text-sm text-muted">
            {registrationScopeLabel(event.registration_scope)}
          </p>
        ) : (
          <form action={setRegistrationScopeAction} className="flex items-end gap-2">
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Cakupan</span>
              <select
                className={inputClass}
                defaultValue={event.registration_scope}
                name="registration_scope"
              >
                <option value="open">Bebas lintas kategori</option>
                <option value="single_entry">Hanya satu entri per atlet</option>
              </select>
            </label>
            <Button size="sm" type="submit">
              Simpan cakupan
            </Button>
          </form>
        )}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Kategori usia</h2>
        <div className="space-y-2">
          {ageCategories.length === 0 ? (
            <p className="text-sm text-muted">Belum ada kategori usia.</p>
          ) : (
            ageCategories.map((category) => (
              <details
                className="rounded-xl border border-border bg-surface-2"
                key={category.id}
                open
              >
                <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-foreground">
                  {category.name} ·{" "}
                  {category.is_active === 1 ? "aktif" : "nonaktif"}
                </summary>
                <div className="flex flex-wrap items-end gap-2 px-3 pb-3">
                <form
                  action={updateAgeCategoryAction}
                  className="flex flex-wrap items-end gap-2"
                >
                  <input name="event_id" type="hidden" value={id} />
                  <input name="category_id" type="hidden" value={category.id} />
                  <label className="space-y-1 text-xs text-muted">
                    <span className="block font-medium text-foreground">
                      Nama
                    </span>
                    <input
                      className={inputClass}
                      defaultValue={category.name}
                      disabled={readOnly}
                      name="name"
                    />
                  </label>
                  <label className="w-full sm:w-24 space-y-1 text-xs text-muted">
                    <span className="block font-medium text-foreground">
                      Urutan
                    </span>
                    <input
                      className={inputClass}
                      defaultValue={category.order_index}
                      disabled={readOnly}
                      name="order_index"
                      type="number"
                    />
                  </label>
                  {isPoolEligibleAgeCategory(category.name) ? (
                    <label className="flex min-h-11 items-center gap-2 text-xs text-muted sm:min-h-10">
                      <input
                        defaultChecked={category.pool_enabled === 1}
                        disabled={readOnly}
                        name="pool_enabled"
                        type="checkbox"
                      />
                      <span className="font-medium text-foreground">
                        Sistem 2 Pool
                      </span>
                    </label>
                  ) : null}
                  {!readOnly ? (
                    <button className={subtleButtonClass} type="submit">
                      Simpan
                    </button>
                  ) : null}
                </form>
                <Badge tone={category.is_active === 1 ? "success" : "neutral"}>
                  {category.is_active === 1 ? "aktif" : "nonaktif"}
                </Badge>
                {category.pool_enabled === 1 ? (
                  <Badge tone="neutral">2 Pool</Badge>
                ) : null}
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
              </details>
            ))
          )}
        </div>

        {!readOnly ? (
          <form
            action={createAgeCategoryAction}
            className="flex flex-wrap items-end gap-2 border-t border-border pt-4"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Nama kategori baru
              </span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="w-full sm:w-24 space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Urutan</span>
              <input className={inputClass} name="order_index" type="number" />
            </label>
            <Button size="sm" type="submit">
              Tambah kategori
            </Button>
          </form>
        ) : null}

        {!readOnly ? (
          <form
            action={createAgeCategoriesBulkAction}
            className="space-y-2 border-t border-border pt-4"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="block space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Tambah banyak kategori usia
              </span>
              <textarea
                aria-label="Nama kategori baru per baris"
                className={inputClass}
                name="names"
                placeholder={"Usia Dini\nPra Remaja\nRemaja\nDewasa"}
                required
                rows={4}
              />
            </label>
            <p className="text-xs text-muted">
              Satu nama per baris. Urutan mengikuti baris dan duplikat dilewati.
            </p>
            <Button size="sm" type="submit">
              Tambah banyak kategori
            </Button>
          </form>
        ) : null}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Kelas tanding</h2>

        {!readOnly ? (
          <TandingClassBulkEditor
            ageCategories={activeCategories.map((category) => ({
              id: category.id,
              name: category.name,
            }))}
            eventId={id}
            existingClasses={tandingClasses.map((row) => ({
              ageCategoryId: row.age_category_id,
              jenkel: row.jenkel,
              name: row.name,
            }))}
          />
        ) : null}

        {tandingClasses.length === 0 ? (
          <p className="text-sm text-muted">Belum ada kelas tanding.</p>
        ) : (
          <div className="space-y-2">
            {tandingClasses.map((row) => {
              const weight = formatClassWeight(row.weight_min, row.weight_max);
              return (
              <details
                className="rounded-xl border border-border bg-surface-2"
                key={row.id}
                open
              >
                <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-foreground">
                  {row.name}
                  {weight ? ` · ${weight}` : ""} ·{" "}
                  {categoryName.get(row.age_category_id) ?? "Kategori"} ·{" "}
                  {row.jenkel}
                </summary>
                <form
                  action={updateTandingClassAction}
                  className="grid items-end gap-2 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                <input name="event_id" type="hidden" value={id} />
                <input name="class_id" type="hidden" value={row.id} />
                <label className="space-y-1 text-xs text-muted sm:col-span-2">
                  <span className="block font-medium text-foreground">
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
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Berat min (Kg)
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.weight_min ?? ""}
                    disabled={readOnly}
                    min={1}
                    name="weight_min"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Berat max (Kg)
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.weight_max ?? ""}
                    disabled={readOnly}
                    min={1}
                    name="weight_max"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Fee override
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.fee_override ?? ""}
                    disabled={readOnly}
                    name="fee_override"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">Kuota</span>
                  <input
                    className={inputClass}
                    defaultValue={row.quota ?? ""}
                    disabled={readOnly}
                    name="quota"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Status
                  </span>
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
              </details>
              );
            })}
          </div>
        )}

        {!readOnly ? (
          <form
            action={createTandingClassAction}
            className="grid items-end gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Kategori usia
              </span>
              <select className={inputClass} name="age_category_id" required>
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Jenkel</span>
              <select className={inputClass} name="jenkel">
                <option value="Putra">Putra</option>
                <option value="Putri">Putri</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted sm:col-span-2">
              <span className="block font-medium text-foreground">
                Nama kelas
              </span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Berat min (Kg)
              </span>
              <input className={inputClass} min={1} name="weight_min" type="number" />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Berat max (Kg)
              </span>
              <input className={inputClass} min={1} name="weight_max" type="number" />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Fee override
              </span>
              <input className={inputClass} name="fee_override" type="number" />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Kuota</span>
              <input className={inputClass} name="quota" type="number" />
            </label>
            <Button size="sm" type="submit">
              Tambah kelas
            </Button>
          </form>
        ) : null}
      </section>

      <section className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">Kategori seni</h2>
        {seniCategories.length === 0 ? (
          <p className="text-sm text-muted">Belum ada kategori seni.</p>
        ) : (
          <div className="space-y-2">
            {seniCategories.map((row) => (
              <details
                className="rounded-xl border border-border bg-surface-2"
                key={row.id}
                open
              >
                <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-foreground">
                  {row.name} ·{" "}
                  {categoryName.get(row.age_category_id) ?? "Kategori"} ·{" "}
                  {row.jenkel} · {row.kategori_seni}
                </summary>
                <form
                  action={updateSeniCategoryAction}
                  className="grid items-end gap-2 px-3 pb-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                <input name="event_id" type="hidden" value={id} />
                <input name="category_id" type="hidden" value={row.id} />
                <label className="space-y-1 text-xs text-muted sm:col-span-2">
                  <span className="block font-medium text-foreground">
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
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Fee override
                  </span>
                  <input
                    className={inputClass}
                    defaultValue={row.fee_override ?? ""}
                    disabled={readOnly}
                    name="fee_override"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">Kuota</span>
                  <input
                    className={inputClass}
                    defaultValue={row.quota ?? ""}
                    disabled={readOnly}
                    name="quota"
                    type="number"
                  />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block font-medium text-foreground">
                    Status
                  </span>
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
              </details>
            ))}
          </div>
        )}

        {!readOnly ? (
          <form
            action={createSeniCategoryAction}
            className="grid items-end gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <input name="event_id" type="hidden" value={id} />
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Kategori usia
              </span>
              <select className={inputClass} name="age_category_id" required>
                {activeCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Jenkel</span>
              <select className={inputClass} name="jenkel">
                <option value="Putra">Putra</option>
                <option value="Putri">Putri</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Nama tampilan
              </span>
              <input className={inputClass} name="name" required />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Kategori seni
              </span>
              <input
                className={inputClass}
                defaultValue="TUNGGAL"
                name="kategori_seni"
                required
              />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Team size
              </span>
              <input
                className={inputClass}
                defaultValue={1}
                name="team_size"
                type="number"
              />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">
                Fee override
              </span>
              <input className={inputClass} name="fee_override" type="number" />
            </label>
            <label className="space-y-1 text-xs text-muted">
              <span className="block font-medium text-foreground">Kuota</span>
              <input className={inputClass} name="quota" type="number" />
            </label>
            <Button size="sm" type="submit">
              Tambah kategori seni
            </Button>
          </form>
        ) : null}
      </section>
    </PageContainer>
  );
}
