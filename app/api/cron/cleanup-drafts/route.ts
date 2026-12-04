import { authorizeCron } from "@/lib/cron-auth";
import { cleanupDrafts } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!authorizeCron(request, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const removed = await cleanupDrafts();
  return Response.json({ removed });
}