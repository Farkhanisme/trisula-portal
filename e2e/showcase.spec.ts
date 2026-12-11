import { createClient } from "@libsql/client";
import { expect, test } from "@playwright/test";
import path from "node:path";

const NOW = "2026-12-04T00:00:00.000Z";
const dbFile = `file:${path.join(process.cwd(), "e2e.db")}`;

const ORG = { id: "showcase-org", name: "Organizer Showcase" };
const EVENT = {
  id: "showcase-event",
  slug: "showcase-terbuka",
  name: "Kejuaraan Showcase Terbuka",
};
const SECOND = {
  id: "showcase-event-2",
  slug: "showcase-kedua",
  name: "Kejuaraan Showcase Kedua",
};
const CLOSED = {
  id: "showcase-closed",
  slug: "showcase-ditutup",
  name: "Event Showcase Ditutup",
};
const LONG = {
  id: "showcase-long",
  slug: "showcase-nama-panjang",
  name: "KejuaraanShowcaseDenganNamaSangatPanjangTanpaSpasiUntukUjiOverflowHorizontal",
};

async function seedShowcase() {
  const client = createClient({ url: dbFile });

  await client.execute("DELETE FROM events WHERE id LIKE 'showcase-%'");
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);

  await client.execute({
    sql: `INSERT INTO organizers (id, name, slug, status, created_at, updated_at)
      VALUES (?, ?, 'organizer-showcase', 'approved', ?, ?)`,
    args: [ORG.id, ORG.name, NOW, NOW],
  });

  const events = [
    {
      ...EVENT,
      status: "published",
      eventDate: "2027-08-17",
      venue: "GOR Trisula",
      city: "Bandung",
    },
    {
      ...SECOND,
      status: "published",
      eventDate: "2027-09-01",
      venue: "GOR Trisula",
      city: "Bandung",
    },
    {
      ...CLOSED,
      status: "registration_closed",
      eventDate: "2027-10-01",
      venue: "GOR Trisula",
      city: "Bandung",
    },
    {
      ...LONG,
      status: "published",
      eventDate: "2027-11-01",
      venue: "GOR Trisula",
      city: "Bandung",
    },
  ];

  for (const event of events) {
    await client.execute({
      sql: `INSERT INTO events
        (id, organizer_id, slug, name, description, venue, city, event_date,
         status, fee_per_entry, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'Event untuk pengujian showcase.', ?, ?, ?, ?, 150000, ?, ?)`,
      args: [
        event.id,
        ORG.id,
        event.slug,
        event.name,
        event.venue,
        event.city,
        event.eventDate,
        event.status,
        NOW,
        NOW,
      ],
    });
  }

  await client.close();
}

async function cleanupShowcase() {
  const client = createClient({ url: dbFile });
  await client.execute("DELETE FROM events WHERE id LIKE 'showcase-%'");
  await client.execute("DELETE FROM organizers WHERE id = ?", [ORG.id]);
  await client.close();
}

test.beforeAll(async () => {
  await seedShowcase();
});

test.afterAll(async () => {
  await cleanupShowcase();
});

test("event tampil sebagai showcase dan bisa difilter", async ({ page }) => {
  await page.goto("/event");
  await expect(
    page.getByRole("link", { name: new RegExp(EVENT.name) }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Ditutup", exact: true }).click();
  await expect(
    page.getByRole("link", { name: new RegExp(CLOSED.name) }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: new RegExp(EVENT.name) }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Semua", exact: true }).click();
  await page.getByLabel("Cari event").fill("tidak-ada-yang-cocok");
  await expect(page.getByText("Tidak ada event yang cocok")).toBeVisible();
  await page.getByRole("button", { name: "Reset filter" }).click();
  await expect(
    page.getByRole("link", { name: new RegExp(EVENT.name) }),
  ).toBeVisible();
});

test("filter tetap muat di 390px", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/event");
  await page.getByRole("button", { name: "Dibuka", exact: true }).click();
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("nama event panjang tidak menimbulkan overflow di 390px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/event", `/event/${LONG.slug}`]) {
    await page.goto(path);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("beranda menampilkan panel status, spotlight, dan showcase", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("home-status-panel")).toBeVisible();
  await expect(page.getByTestId("event-spotlight")).toBeVisible();
  await expect(page.getByTestId("showcase-card").first()).toBeVisible();
  await expect(
    page
      .getByTestId("upcoming-events")
      .getByRole("link", { name: new RegExp(CLOSED.name) }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Lihat semua event" }),
  ).toBeVisible();

  const toggle = page.getByTestId("theme-toggle");
  await toggle.click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("shell auth memakai panel glass dan toggle tema tetap ada", async ({ page }) => {
  await page.goto("/masuk");
  await expect(page.getByTestId("auth-shell")).toBeVisible();
  await expect(page.getByTestId("theme-toggle")).toBeVisible();
});
