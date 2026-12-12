"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { isValidPhone } from "@/lib/validation/contact";

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function updateContactAction(formData: FormData): Promise<void> {
  const auth = await requireUser("/akun");
  const phone = field(formData, "contact_phone");

  if (phone && !isValidPhone(phone)) {
    redirect("/akun?error=kontak");
  }

  const db = getDb();
  await db
    .update(users)
    .set({
      contact_phone: phone || null,
      updated_at: new Date().toISOString(),
    })
    .where(eq(users.id, auth.user.id));

  revalidatePath("/akun");
  redirect("/akun?kontak=1");
}
