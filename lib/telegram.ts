import { getEnv } from "./env";

export type TelegramRef = {
  chatId: string;
  messageId: string;
  fileId: string;
  fileUniqueId: string | null;
};

export type UploadToTelegramInput = {
  bytes: Uint8Array;
  filename: string;
  mime: string;
  caption?: string;
  /** Defaults to `TELEGRAM_CHAT_ID` (the payment-proof channel). */
  chatId?: string;
};

type TelegramResponse<T> = {
  ok: boolean;
  result?: T;
  description?: string;
};

type TelegramDocument = {
  file_id: string;
  file_unique_id?: string;
};

function apiBase(): string {
  return process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org";
}

function botToken(): string {
  return getEnv().TELEGRAM_BOT_TOKEN;
}

/**
 * Call a Bot API method without ever putting the bot token in an error message
 * or response surfaced to callers (Spec §9).
 */
async function callTelegram<T>(
  method: string,
  init: RequestInit,
): Promise<T> {
  const response = await fetch(`${apiBase()}/bot${botToken()}/${method}`, init);

  if (!response.ok) {
    throw new Error(`Telegram ${method} gagal (HTTP ${response.status})`);
  }

  const payload = (await response.json()) as TelegramResponse<T>;
  if (!payload.ok || !payload.result) {
    throw new Error(`Telegram ${method} gagal`);
  }

  return payload.result;
}

/**
 * Upload a document to a Telegram channel. Returns opaque Telegram references;
 * the bot token and file URL never leave the server.
 */
export async function uploadToTelegram(
  input: UploadToTelegramInput,
): Promise<TelegramRef> {
  const chatId = input.chatId ?? getEnv().TELEGRAM_CHAT_ID;
  const form = new FormData();
  form.set("chat_id", chatId);
  if (input.caption) {
    form.set("caption", input.caption);
  }
  form.set(
    "document",
    new Blob([input.bytes as BlobPart], { type: input.mime }),
    input.filename,
  );

  const result = await callTelegram<{
    message_id: number;
    document?: TelegramDocument;
  }>("sendDocument", { method: "POST", body: form });

  if (!result.document?.file_id) {
    throw new Error("Telegram sendDocument tidak mengembalikan file_id");
  }

  return {
    chatId,
    messageId: String(result.message_id),
    fileId: result.document.file_id,
    fileUniqueId: result.document.file_unique_id ?? null,
  };
}

/**
 * Download a document by its Telegram `file_id`. Used by the authenticated
 * proxy route; callers must authorize the file row before calling this.
 */
export async function downloadFromTelegram(
  fileId: string,
): Promise<Uint8Array> {
  const file = await callTelegram<{ file_path?: string }>("getFile", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ file_id: fileId }),
  });

  if (!file.file_path) {
    throw new Error("Telegram getFile tidak mengembalikan file_path");
  }

  const response = await fetch(
    `${apiBase()}/file/bot${botToken()}/${file.file_path}`,
  );
  if (!response.ok) {
    throw new Error(`Telegram unduh file gagal (HTTP ${response.status})`);
  }

  return new Uint8Array(await response.arrayBuffer());
}

/**
 * Delete a message the bot sent. Telegram only allows this within a limited
 * time window; callers must not retry indefinitely.
 */
export async function deleteTelegramMessage(
  chatId: string,
  messageId: string,
): Promise<void> {
  await callTelegram<boolean>("deleteMessage", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: Number(messageId) }),
  });
}
