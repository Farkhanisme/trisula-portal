import { expect, test } from "bun:test";
import { GET } from "../../app/api/cron/maintenance/route";

test("maintenance menolak request tanpa secret yang valid", async () => {
  const previous = process.env.CRON_SECRET;
  process.env.CRON_SECRET = "secret-uji";

  const response = await GET(
    new Request("http://localhost/api/cron/maintenance"),
  );
  expect(response.status).toBe(401);

  if (previous === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = previous;
  }
});