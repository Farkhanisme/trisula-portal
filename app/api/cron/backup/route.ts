import { authorizeCron } from "@/lib/cron-auth";
import { cleanupBackupMessages, runBackup } from "@/lib/backup";
import { deleteTelegramMessage } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  if (!authorizeCron(request, secret)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const result = await runBackup();
  await cleanupBackupMessages({ deleteMessage: deleteTelegramMessage });

  return Response.json(result);
}