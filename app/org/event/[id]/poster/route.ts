import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOrganizerMutation } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { saveFile } from "@/lib/files";
import {
  EVENT_POSTER_MAX_BYTES,
  EVENT_POSTER_MIME_TYPES,
} from "@/lib/validation/event";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function fail(id: string, code: string): never {
  redirect(`/org/event/${id}?error=${code}`);
}

export async function POST(request: Request, context: RouteContext) {
  const { id } = await context.params;
  const auth = await requireOrganizerMutation(id, `/org/event/${id}`);

  const formData = await request.formData();
  const file = formData.get("poster");

  if (!(file instanceof File) || file.size === 0) {
    fail(id, "poster_file");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength > EVENT_POSTER_MAX_BYTES) {
    fail(id, "poster_ukuran");
  }
  if (!EVENT_POSTER_MIME_TYPES.has(file.type)) {
    fail(id, "poster_mime");
  }

  const row = await saveFile({
    bytes,
    filename: file.name,
    mime: file.type,
    kind: "event_poster",
    uploaderUserId: auth.user.id,
    organizerId: auth.organizerId,
    eventId: id,
  });

  const db = getDb();
  const [event] = await db
    .select({ slug: events.slug })
    .from(events)
    .where(eq(events.id, id))
    .limit(1);

  await db
    .update(events)
    .set({ poster_file_id: row.id, updated_at: new Date().toISOString() })
    .where(eq(events.id, id));

  revalidatePath(`/org/event/${id}`);
  revalidatePath("/event");
  if (event?.slug) {
    revalidatePath(`/event/${event.slug}`);
  }
  redirect(`/org/event/${id}?poster=1`);
}
