import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { getEnv } from "../env";
import * as schema from "./schema";

export function createDb(url: string, token?: string) {
  const client = createClient({ url, authToken: token });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;

let defaultDb: Db | undefined;

/**
 * Lazily build the production client. Env validation happens on first use so
 * that importing modules during `next build` does not require runtime secrets.
 */
export function getDb(): Db {
  if (!defaultDb) {
    const env = getEnv();
    defaultDb = createDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  }

  return defaultDb;
}

export { schema };
