import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import {
  SUPPORT_ACCESS_COOKIE,
  SUPPORT_ACCESS_TTL_MS,
  grantSupportAccess,
} from "@/lib/auth/support-access";
import { getDb } from "@/lib/db/client";
import { organizers } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await requirePlatformAdmin();
  const { id } = await context.params;
  const formData = await request.formData();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!reason) {
    redirect(`/platform/penyelenggara/${id}?error=dukungan`);
  }

  const db = getDb();
  const [organizer] = await db
    .select({ id: organizers.id })
    .from(organizers)
    .where(eq(organizers.id, id))
    .limit(1);

  if (!organizer) {
    redirect("/platform/penyelenggara");
  }

  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for");
  const ip = forwarded
    ? forwarded.split(",")[0].trim()
    : requestHeaders.get("x-real-ip");

  const grant = await grantSupportAccess(id, auth.user.id, reason, {
    db,
    ip,
  });

  const cookieStore = await cookies();
  cookieStore.set(SUPPORT_ACCESS_COOKIE, grant.cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(SUPPORT_ACCESS_TTL_MS / 1000),
    expires: grant.expiresAt,
  });

  redirect(`/platform/penyelenggara/${id}?dukungan=aktif`);
}
