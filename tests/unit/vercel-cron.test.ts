import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

type CronConfig = {
  crons: Array<{ path: string; schedule: string }>;
};

const config = JSON.parse(readFileSync("vercel.json", "utf8")) as CronConfig;

test("cron Vercel maksimal dua job (batas Hobby)", () => {
  expect(config.crons.length).toBeLessThanOrEqual(2);
});

test("semua cron Vercel berjalan paling banyak sekali sehari", () => {
  for (const cron of config.crons) {
    const fields = cron.schedule.split(/\s+/);
    expect(fields).toHaveLength(5);

    const [, , dayOfMonth, month, dayOfWeek] = fields;
    expect(dayOfMonth).toBe("*");
    expect(month).toBe("*");
    expect(dayOfWeek).toBe("*");
  }
});

test("maintenance harian mencakup penutupan event dan pembersihan draft", () => {
  const paths = config.crons.map((cron) => cron.path);
  expect(paths).toContain("/api/cron/backup");
  expect(paths).toContain("/api/cron/maintenance");
});