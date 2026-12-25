"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "../lib/auth/guards";
import {
  ConfigDuplicateError,
  ConfigFrozenError,
  ConfigValidationError,
  EventConfigForbiddenError,
  EventConfigNotFoundError,
  createAgeCategory,
  createAgeCategoriesBulk,
  createSeniCategory,
  createTandingClass,
  createTandingClassesBulk,
  deactivateAgeCategory,
  setRegistrationScope,
  setSeniMode,
  updateAgeCategory,
  updateSeniCategory,
  updateTandingClass,
  type BulkTandingClassInput,
} from "../lib/validation/config";
import type { RegistrationScope } from "../lib/registration/scope";
import type { SeniMode } from "../lib/validation/config";
function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function optionalNumber(formData: FormData, key: string): number | null {
  const raw = field(formData, key);
  if (!raw) return null;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : null;
}

function optionalInt(formData: FormData, key: string): number | undefined {
  const raw = field(formData, key);
  if (!raw) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : undefined;
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

function mapError(error: unknown, path: string): never {
  if (error instanceof ConfigFrozenError) fail(path, "frozen");
  if (error instanceof ConfigDuplicateError) fail(path, "duplikat");
  if (error instanceof ConfigValidationError) fail(path, "validasi");
  if (error instanceof EventConfigForbiddenError || error instanceof EventConfigNotFoundError) {
    fail(path, "akses");
  }
  fail(path, "gagal");
}

function basePath(eventId: string): string {
  return `/org/event/${eventId}/kategori`;
}

async function guard(path: string) {
  return requireOrganizerMutation(undefined, path);
}

export async function createAgeCategoryAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    await createAgeCategory({
      eventId,
      actorUserId: context.user.id,
      name: field(formData, "name"),
      orderIndex: optionalInt(formData, "order_index"),
      poolEnabled: formData.get("pool_enabled") === "on",
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function createAgeCategoriesBulkAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  const names = field(formData, "names")
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean);

  try {
    await createAgeCategoriesBulk({
      eventId,
      actorUserId: context.user.id,
      names,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function updateAgeCategoryAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const categoryId = field(formData, "category_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    await updateAgeCategory(eventId, categoryId, {
      actorUserId: context.user.id,
      name: field(formData, "name") || undefined,
      orderIndex: optionalInt(formData, "order_index"),
      poolEnabled: formData.get("pool_enabled") === "on",
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function deactivateAgeCategoryAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const categoryId = field(formData, "category_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    await deactivateAgeCategory(eventId, categoryId, {
      actorUserId: context.user.id,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function createTandingClassAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    await createTandingClass({
      eventId,
      actorUserId: context.user.id,
      ageCategoryId: field(formData, "age_category_id"),
      jenkel: field(formData, "jenkel"),
      name: field(formData, "name"),
      weightMin: optionalNumber(formData, "weight_min"),
      weightMax: optionalNumber(formData, "weight_max"),
      feeOverride: optionalNumber(formData, "fee_override"),
      quota: optionalNumber(formData, "quota"),
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export type BulkClassResult =
  | { ok: true; created: number; skipped: number }
  | { ok: false; message: string };

export async function createTandingClassesBulkAction(input: {
  eventId: string;
  ageCategoryId: string;
  rows: BulkTandingClassInput[];
}): Promise<BulkClassResult> {
  if (!input.eventId) {
    return { ok: false, message: "Event tidak valid." };
  }

  const context = await requireOrganizerMutation(input.eventId);

  try {
    const result = await createTandingClassesBulk({
      eventId: input.eventId,
      ageCategoryId: input.ageCategoryId,
      actorUserId: context.user.id,
      rows: input.rows,
    });
    revalidatePath(basePath(input.eventId));
    return { ok: true, ...result };
  } catch (error) {
    if (
      error instanceof ConfigValidationError ||
      error instanceof ConfigFrozenError ||
      error instanceof ConfigDuplicateError ||
      error instanceof EventConfigForbiddenError ||
      error instanceof EventConfigNotFoundError
    ) {
      return { ok: false, message: error.message };
    }
    throw error;
  }
}

export async function updateTandingClassAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const classId = field(formData, "class_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    const hasFee = formData.has("fee_override");
    const hasWeight =
      formData.has("weight_min") && formData.has("weight_max");
    await updateTandingClass(eventId, classId, {
      actorUserId: context.user.id,
      name: field(formData, "name") || undefined,
      weightMin: hasWeight ? optionalNumber(formData, "weight_min") : undefined,
      weightMax: hasWeight ? optionalNumber(formData, "weight_max") : undefined,
      feeOverride: hasFee ? optionalNumber(formData, "fee_override") : undefined,
      quota: optionalNumber(formData, "quota"),
      isActive: field(formData, "is_active") === "1" ? true : undefined,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function createSeniCategoryAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    await createSeniCategory({
      eventId,
      actorUserId: context.user.id,
      ageCategoryId: field(formData, "age_category_id"),
      jenkel: field(formData, "jenkel"),
      name: field(formData, "name"),
      kategoriSeni: field(formData, "kategori_seni"),
      teamSize: optionalInt(formData, "team_size") ?? 1,
      feeOverride: optionalNumber(formData, "fee_override"),
      quota: optionalNumber(formData, "quota"),
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function updateSeniCategoryAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const categoryId = field(formData, "category_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  try {
    const hasFee = formData.has("fee_override");
    await updateSeniCategory(eventId, categoryId, {
      actorUserId: context.user.id,
      name: field(formData, "name") || undefined,
      feeOverride: hasFee ? optionalNumber(formData, "fee_override") : undefined,
      quota: optionalNumber(formData, "quota"),
      isActive: field(formData, "is_active") === "1" ? true : undefined,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}

export async function setSeniModeAction(formData: FormData): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  const mode = field(formData, "seni_mode") as SeniMode;

  try {
    await setSeniMode(eventId, mode, { actorUserId: context.user.id });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}
export async function setRegistrationScopeAction(
  formData: FormData,
): Promise<void> {
  const eventId = field(formData, "event_id");
  const path = basePath(eventId);
  const context = await guard(path);
  if (!eventId) redirect("/org/event");

  const scope = field(formData, "registration_scope") as RegistrationScope;

  try {
    await setRegistrationScope(eventId, scope, {
      actorUserId: context.user.id,
    });
  } catch (error) {
    mapError(error, path);
  }

  revalidatePath(path);
  redirect(`${path}?saved=1`);
}
