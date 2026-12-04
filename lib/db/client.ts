import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export function createDb(url: string, token?: string) {
  const client = createClient({ url, authToken: token });
  return drizzle(client, { schema });
}

export type Db = ReturnType<typeof createDb>;

export { schema };
