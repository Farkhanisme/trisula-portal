import { and, count, eq } from "drizzle-orm";
import { ForbiddenError, requireOrganizerMutation } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { invoices, registrations } from "@/lib/db/schema";
import {
  ExportTooLargeError,
  buildAndRecordExport,
} from "@/lib/export/package";
import { ExportValidationError } from "@/lib/export/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function handle(request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const auth = await requireOrganizerMutation(id, `/org/event/${id}/ekspor`);
    void auth;

    const db = getDb();
    const [eligible] = await db
      .select({ total: count() })
      .from(registrations)
      .innerJoin(
        invoices,
        eq(invoices.submission_id, registrations.submission_id),
      )
      .where(
        and(
          eq(registrations.event_id, id),
          eq(registrations.status, "verified"),
          eq(invoices.status, "paid"),
        ),
      );

    if (!eligible || Number(eligible.total) === 0) {
      return new Response(
        "Belum ada registrasi terverifikasi dengan invoice lunas.",
        { status: 400 },
      );
    }

    const built = await buildAndRecordExport(id, auth.user.id);

    return new Response(built.zip as BlobPart, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${built.fileName}"`,
        "Content-Length": String(built.zip.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ExportTooLargeError) {
      return new Response(error.message, { status: 413 });
    }
    if (error instanceof ExportValidationError) {
      return new Response(
        error.errors
          .slice(0, 5)
          .map((issue) => `${issue.sheet}${issue.row ? ` baris ${issue.row}` : ""}: ${issue.pesan}`)
          .join("\n"),
        { status: 400 },
      );
    }
    if (error instanceof ForbiddenError) {
      return new Response("Forbidden", { status: 403 });
    }
    return new Response("Gagal membuat paket ekspor", { status: 500 });
  }
}

export async function GET(request: Request, context: RouteContext) {
  return handle(request, context);
}

export async function POST(request: Request, context: RouteContext) {
  return handle(request, context);
}