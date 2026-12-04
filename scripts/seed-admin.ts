import { eq } from "drizzle-orm";
import { ulid } from "ulid";
import { hashPassword } from "../lib/auth/password";
import { getDb } from "../lib/db/client";
import { users } from "../lib/db/schema";

/**
 * Create or refresh the platform admin. The initial password is never logged;
 * the account always starts in `must_change_password = 1` state.
 */
async function main() {
  const username = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!username || !password) {
    throw new Error("ADMIN_USERNAME dan ADMIN_PASSWORD wajib diisi");
  }

  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD minimal 8 karakter");
  }

  const db = getDb();
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  if (existing) {
    await db
      .update(users)
      .set({
        password_hash: passwordHash,
        display_name: "Platform Admin",
        is_platform_admin: 1,
        must_change_password: 1,
        status: "active",
        updated_at: now,
      })
      .where(eq(users.id, existing.id));
  } else {
    await db.insert(users).values({
      id: ulid(),
      username,
      password_hash: passwordHash,
      display_name: "Platform Admin",
      is_platform_admin: 1,
      must_change_password: 1,
      status: "active",
      created_at: now,
      updated_at: now,
    });
  }

  console.log(`Admin platform siap: ${username}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
