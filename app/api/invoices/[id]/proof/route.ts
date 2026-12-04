import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/guards";
import {
  InvoiceForbiddenError,
  InvoiceNotFoundError,
  InvoiceStateError,
  InvoiceValidationError,
  ProofRateLimitError,
  uploadProof,
} from "@/lib/invoice/state";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const auth = await getAuthContext();
  if (!auth) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  const formData = await request.formData();
  const file = formData.get("proof");

  if (!(file instanceof File) || file.size === 0) {
    return new Response("Pilih file bukti terlebih dahulu", { status: 400 });
  }

  try {
    await uploadProof(
      id,
      {
        bytes: new Uint8Array(await file.arrayBuffer()),
        filename: file.name,
        mime: file.type,
      },
      { userId: auth.user.id },
    );
  } catch (error) {
    if (error instanceof ProofRateLimitError) {
      return new Response(error.message, { status: 429 });
    }
    if (error instanceof InvoiceValidationError) {
      return new Response(error.message, { status: 400 });
    }
    if (error instanceof InvoiceForbiddenError) {
      return new Response("Forbidden", { status: 403 });
    }
    if (error instanceof InvoiceNotFoundError) {
      return new Response("Not found", { status: 404 });
    }
    if (error instanceof InvoiceStateError) {
      return new Response(error.message, { status: 409 });
    }
    return new Response("Gagal mengunggah bukti", { status: 500 });
  }

  revalidatePath(`/akun/tagihan/${id}`);
  redirect(`/akun/tagihan/${id}?proof=1`);
}