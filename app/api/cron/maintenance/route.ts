import { authorizeCron } from "@/lib/cron-auth";
import { cleanupDrafts, closeExpiredRegistrations } from "@/lib/operations";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Daily maintenance for Vercel Hobby, which only allows daily cron jobs.
 * Runs the two housekeeping tasks that previously had separate schedules.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!authorizeCron(request, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const closed = await closeExpiredRegistrations();
  const removed = await cleanupDrafts();

  return Response.json({ closed, removed });
}