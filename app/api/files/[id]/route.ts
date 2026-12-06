import { cookies } from "next/headers";
import {
  FileAccessDeniedError,
  FileNotFoundError,
  getAuthorizedFile,
  type FileAccessUser,
} from "@/lib/files";
import { SESSION_COOKIE, getSessionUser } from "@/lib/auth/session";
import {
  SUPPORT_ACCESS_COOKIE,
  readSupportAccess,
} from "@/lib/auth/support-access";
import { downloadFromTelegram } from "@/lib/telegram";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const cookieStore = await cookies();
    const session = await getSessionUser(
      cookieStore.get(SESSION_COOKIE)?.value,
    );
    const support = readSupportAccess(
      cookieStore.get(SUPPORT_ACCESS_COOKIE)?.value,
    );

    const viewer: FileAccessUser | null = session
      ? {
          id: session.user.id,
          isPlatformAdmin: session.user.is_platform_admin === 1,
          supportAccess: support
            ? { organizerId: support.organizerId }
            : null,
        }
      : null;

    const file = await getAuthorizedFile(id, viewer);
    const bytes = await downloadFromTelegram(file.telegram_file_id);
    // Event logos/posters are marked `public, max-age=300` for parity with the
    // existing logo flow. On the stated platform (Vercel), `max-age` without
    // `s-maxage` is a browser cache (per-user), and the origin re-authorizes
    // cache misses, so images for non-public (draft/archived) events are not
    // served cross-user.
    const isPublicImage =
      file.kind === "event_logo" ||
      file.kind === "event_poster" ||
      file.kind === "organizer_logo";

    return new Response(new Blob([bytes as BlobPart], { type: file.mime }), {
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": isPublicImage
          ? "public, max-age=300"
          : "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (
      error instanceof FileNotFoundError ||
      error instanceof FileAccessDeniedError
    ) {
      return new Response("Tidak ditemukan", { status: 404 });
    }

    return new Response("Gagal memuat file", { status: 502 });
  }
}
