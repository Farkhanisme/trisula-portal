import { authorizeCron } from "@/lib/cron-auth";
import { closeExpiredRegistrations } from "@/lib/operations";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!authorizeCron(request, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const closed = await closeExpiredRegistrations();
  return Response.json({ closed });
}