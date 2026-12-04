"use server";

import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ulid } from "ulid";
import { hashPassword, verifyPassword } from "../lib/auth/password";
import {
  SESSION_COOKIE,
  createSession,
  deleteSession,
  deleteUserSessions,
  hashToken,
  rotateSession,
  sessionCookieOptions,
} from "../lib/auth/session";
import { requireUser, PASSWORD_CHANGE_PATH } from "../lib/auth/guards";
import { getDb } from "../lib/db/client";
import {
  audit_logs,
  organizer_members,
  organizers,
  users,
} from "../lib/db/schema";
import { checkLoginRateLimit, recordLoginFailure } from "../lib/rate-limit";

const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const MIN_PASSWORD_LENGTH = 8;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

async function requestIp(): Promise<string> {
  try {
    const requestHeaders = await headers();
    const forwarded = requestHeaders.get("x-forwarded-for");
    if (forwarded) {
      return forwarded.split(",")[0].trim();
    }
    return requestHeaders.get("x-real-ip") ?? "127.0.0.1";
  } catch {
    return "127.0.0.1";
  }
}

function slugify(value: string): string {
  const base = value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60);

  return base || "penyelenggara";
}

function fail(path: string, code: string): never {
  redirect(`${path}?error=${code}`);
}

export async function loginAction(formData: FormData): Promise<void> {
  const username = normalizeUsername(text(formData, "username"));
  const password = String(formData.get("password") ?? "");
  const db = getDb();
  const ip = await requestIp();

  if (!username || !password) {
    fail("/masuk", "kosong");
  }

  if (!(await checkLoginRateLimit(username, ip, db))) {
    fail("/masuk", "batas");
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await recordLoginFailure(username, ip, db);
    fail("/masuk", "generik");
  }

  if (user.status !== "active") {
    fail("/masuk", "ditangguhkan");
  }

  const now = new Date();
  const { token } = await createSession(user.id, { ip }, db);

  await db
    .update(users)
    .set({ last_login_at: now.toISOString(), updated_at: now.toISOString() })
    .where(eq(users.id, user.id));

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());

  redirect(user.must_change_password === 1 ? PASSWORD_CHANGE_PATH : "/akun");
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;

  if (token) {
    await deleteSession(token);
  }

  cookieStore.delete(SESSION_COOKIE);
  redirect("/masuk");
}

export async function registerRegistrantAction(
  formData: FormData,
): Promise<void> {
  const username = normalizeUsername(text(formData, "username"));
  const password = String(formData.get("password") ?? "");
  const displayName = text(formData, "display_name");
  const phone = text(formData, "contact_phone");
  const db = getDb();

  if (!USERNAME_PATTERN.test(username)) {
    fail("/daftar", "username");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    fail("/daftar", "password");
  }
  if (!displayName) {
    fail("/daftar", "nama");
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (existing) {
    fail("/daftar", "username-terpakai");
  }

  const now = new Date().toISOString();

  try {
    await db.insert(users).values({
      id: ulid(),
      username,
      password_hash: await hashPassword(password),
      display_name: displayName,
      contact_phone: phone || null,
      is_platform_admin: 0,
      must_change_password: 0,
      status: "active",
      created_at: now,
      updated_at: now,
    });
  } catch {
    fail("/daftar", "username-terpakai");
  }

  redirect("/masuk?daftar=1");
}

export async function registerOrganizerAction(
  formData: FormData,
): Promise<void> {
  const username = normalizeUsername(text(formData, "username"));
  const password = String(formData.get("password") ?? "");
  const displayName = text(formData, "display_name");
  const phone = text(formData, "contact_phone");
  const organizerName = text(formData, "organizer_name");
  const db = getDb();

  if (!USERNAME_PATTERN.test(username)) {
    fail("/daftar-penyelenggara", "username");
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    fail("/daftar-penyelenggara", "password");
  }
  if (!displayName) {
    fail("/daftar-penyelenggara", "nama");
  }
  if (!organizerName) {
    fail("/daftar-penyelenggara", "organisasi");
  }

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (existing) {
    fail("/daftar-penyelenggara", "username-terpakai");
  }

  const now = new Date().toISOString();
  const userId = ulid();
  const organizerId = ulid();

  try {
    await db.batch([
      db.insert(users).values({
        id: userId,
        username,
        password_hash: await hashPassword(password),
        display_name: displayName,
        contact_phone: phone || null,
        is_platform_admin: 0,
        must_change_password: 0,
        status: "active",
        created_at: now,
        updated_at: now,
      }),
      db.insert(organizers).values({
        id: organizerId,
        name: organizerName,
        slug: `${slugify(organizerName)}-${ulid().slice(-6).toLowerCase()}`,
        contact_name: displayName,
        contact_phone: phone || null,
        status: "pending",
        created_at: now,
        updated_at: now,
      }),
      db.insert(organizer_members).values({
        id: ulid(),
        organizer_id: organizerId,
        user_id: userId,
        role: "owner",
        created_at: now,
      }),
    ]);
  } catch {
    fail("/daftar-penyelenggara", "gagal");
  }

  redirect("/masuk?daftar=penyelenggara");
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const oldPassword = String(formData.get("old_password") ?? "");
  const newPassword = String(formData.get("new_password") ?? "");
  const confirmPassword = String(formData.get("confirm_password") ?? "");
  const db = getDb();
  const auth = await requireUser(PASSWORD_CHANGE_PATH, db);

  if (newPassword.length < MIN_PASSWORD_LENGTH) {
    fail(PASSWORD_CHANGE_PATH, "password");
  }
  if (newPassword !== confirmPassword) {
    fail(PASSWORD_CHANGE_PATH, "konfirmasi");
  }
  if (!(await verifyPassword(oldPassword, auth.user.password_hash))) {
    fail(PASSWORD_CHANGE_PATH, "lama");
  }

  const now = new Date().toISOString();
  await db
    .update(users)
    .set({
      password_hash: await hashPassword(newPassword),
      must_change_password: 0,
      updated_at: now,
    })
    .where(eq(users.id, auth.user.id));

  const cookieStore = await cookies();
  const currentToken = cookieStore.get(SESSION_COOKIE)?.value ?? "";
  await deleteUserSessions(auth.user.id, db, hashToken(currentToken));
  const { token } = await rotateSession(
    currentToken,
    auth.user.id,
    { ip: await requestIp() },
    db,
  );

  await db.insert(audit_logs).values({
    id: ulid(),
    actor_user_id: auth.user.id,
    actor_role: auth.user.is_platform_admin === 1 ? "platform_admin" : "user",
    action: "user.change_password",
    target_type: "user",
    target_id: auth.user.id,
    created_at: now,
  });

  cookieStore.set(SESSION_COOKIE, token, sessionCookieOptions());
  redirect("/akun?password=berhasil");
}
