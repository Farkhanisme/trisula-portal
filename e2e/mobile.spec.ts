import { expect, test, type Page } from "@playwright/test";
import {
  cleanupMobileFixtures,
  login,
  MF_EVENT_SLUG,
  MF_USERS,
  noHorizontalScroll,
  seedMobileFixtures,
} from "./mobile-fixtures";

test.beforeAll(async () => {
  await seedMobileFixtures();
});

test.afterAll(async () => {
  await cleanupMobileFixtures();
});

async function expectControlFonts(page: Page, path: string): Promise<void> {
  const small = await page.evaluate(() => {
    const excluded = new Set([
      "hidden",
      "checkbox",
      "radio",
      "file",
      "submit",
      "button",
      "reset",
    ]);
    return [...document.querySelectorAll<HTMLElement>("input, select, textarea")]
      .filter((el) => {
        if (
          el instanceof HTMLInputElement &&
          excluded.has(el.type.toLowerCase())
        ) {
          return false;
        }
        if (el.offsetParent === null) return false;
        return parseFloat(getComputedStyle(el).fontSize) < 16;
      })
      .map((el) => ({
        tag: el.tagName,
        name: el.getAttribute("name"),
        size: getComputedStyle(el).fontSize,
      }));
  });
  expect(small, path).toEqual([]);
}

test.describe("kontrol form ramah sentuh", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("input dan tombol memenuhi ukuran minimum", async ({ page }) => {
    await page.goto("/masuk");
    const input = page.locator('input[name="username"]');
    const font = await input.evaluate((el) =>
      parseFloat(getComputedStyle(el).fontSize),
    );
    expect(font).toBeGreaterThanOrEqual(16);

    const button = page.getByRole("button", { name: "Masuk" });
    const box = await button.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  });
});

test.describe("font kontrol 16px di mobile", () => {
  test("semua input teks utama minimal 16px di 390px", async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 390, height: 844 });

    for (const path of ["/masuk", "/daftar", "/daftar-penyelenggara"]) {
      await page.goto(path);
      await expectControlFonts(page, path);
    }

    await login(page, MF_USERS.reg);
    for (const path of ["/akun/atlet/baru", "/akun/password"]) {
      await page.goto(path);
      await expectControlFonts(page, path);
    }
    await page.goto(`/event/${MF_EVENT_SLUG}/daftar`);
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();
    await expectControlFonts(page, `/event/${MF_EVENT_SLUG}/daftar#kategori`);

    await login(page, MF_USERS.owner);
    for (const path of [
      `/org/event/${MF_EVENT_SLUG}/kategori`,
      `/org/event/${MF_EVENT_SLUG}/verifikasi`,
      `/org/event/${MF_EVENT_SLUG}/verifikasi/mf-sub`,
      `/org/event/${MF_EVENT_SLUG}/audit`,
    ]) {
      await page.goto(path);
      await expectControlFonts(page, path);
    }

    await login(page, MF_USERS.admin);
    await page.goto("/platform/penyelenggara/mf-org");
    await expectControlFonts(page, "/platform/penyelenggara/mf-org");
  });
});

test.describe("halaman publik", () => {
  for (const width of [320, 360, 390, 414]) {
    test(`tanpa overflow di ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const path of [
        "/",
        "/event",
        "/cara-daftar",
        "/masuk",
        "/daftar",
        "/daftar-penyelenggara",
      ]) {
        await noHorizontalScroll(page, path);
      }
    });
  }

  test("poster kartu event tidak memenuhi layar di 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event");
    const poster = page.locator("img[alt='Poster event']").first();
    await expect(poster).toBeVisible();
    const box = await poster.boundingBox();
    expect(box?.height ?? 0).toBeLessThanOrEqual(240);
  });

  test("padding halaman 16px di 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    for (const path of ["/", "/event", "/cara-daftar", "/masuk"]) {
      await page.goto(path);
      const padding = await page
        .locator('main, [data-testid="page-container"]')
        .last()
        .evaluate((el) => getComputedStyle(el).paddingLeft);
      expect(padding, path).toBe("16px");
    }
  });
});

test.describe("navigasi mobile", () => {
  test("menu terbuka dan tertutup di 390px", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event");
    const toggle = page.getByTestId("mobile-nav-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    const panel = page.getByTestId("mobile-nav-panel");
    await expect(panel).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    const controls = await toggle.getAttribute("aria-controls");
    expect(controls).toBeTruthy();
    await expect(page.locator(`[id="${controls}"]`)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });

  test("nav desktop tetap di 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 844 });
    await page.goto("/event");
    await expect(page.getByTestId("mobile-nav-toggle")).toBeHidden();
    await expect(page.getByRole("link", { name: "Beranda" })).toBeVisible();
  });
});

test.describe("tabel responsif", () => {
  test("kuota event tampil sebagai kartu di mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/event/mf-event");
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeHidden();
  });

  test("kuota event tampil sebagai tabel di desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto("/event/mf-event");
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeHidden();
  });
});

test.describe("wizard pendaftaran", () => {
  test("action bar dan checkbox ramah sentuh di mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, MF_USERS.reg);
    await page.goto(`/event/${MF_EVENT_SLUG}/daftar`);
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: "Lanjut pilih kategori" }).click();

    const bar = page.getByTestId("action-bar");
    await expect(bar).toBeVisible();
    expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe(
      "sticky",
    );
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const box = await bar.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(844);

    const checkbox = page.getByRole("checkbox").first();
    const cbox = await checkbox.boundingBox();
    expect(cbox?.height ?? 0).toBeGreaterThanOrEqual(20);

    const athleteCard = page
      .locator("details", { hasText: "Atlet Mobile" })
      .first();
    await expect(athleteCard).toBeVisible();
    await expect(athleteCard).toHaveAttribute("open", "");
    await athleteCard.locator("summary").click();
    await expect(athleteCard).not.toHaveAttribute("open", "");
    await expect(athleteCard.locator("select").first()).toBeHidden();
  });
});

test.describe("daftar akun", () => {
  test("atlet dan pendaftaran tampil sebagai kartu di mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, MF_USERS.reg);
    for (const path of ["/akun/atlet", "/akun/pendaftaran"]) {
      await page.goto(path);
      await expect(
        page.getByTestId("responsive-table-mobile").first(),
      ).toBeVisible();
      await expect(
        page.getByTestId("responsive-table-desktop").first(),
      ).toBeHidden();
    }
  });

  test("atlet tampil sebagai tabel di desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });
    await login(page, MF_USERS.reg);
    await page.goto("/akun/atlet");
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeHidden();
  });
});

test.describe("detail akun", () => {
  test("detail pendaftaran dan tagihan tidak overflow di 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await login(page, MF_USERS.reg);

    await page.goto("/akun/pendaftaran/mf-sub");
    const reason = page.locator('input[name="reason"]');
    const box = await reason.boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(288);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await page.goto("/akun/tagihan/mf-inv");
    const invoiceNumber = page
      .getByText(/INV\/mf-event\/2026\/0000000000000001/)
      .first();
    await expect(invoiceNumber).toBeVisible();
    const invoiceBox = await invoiceNumber.boundingBox();
    expect((invoiceBox?.x ?? 0) + (invoiceBox?.width ?? 0)).toBeLessThanOrEqual(
      320,
    );
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
  });
});

test.describe("daftar organizer", () => {
  test("event, staf, dan verifikasi tampil sebagai kartu di mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, MF_USERS.owner);
    for (const path of [
      "/org/event",
      "/org/staf",
      "/org/event/mf-event/verifikasi",
    ]) {
      await page.goto(path);
      await expect(
        page.getByTestId("responsive-table-mobile").first(),
      ).toBeVisible();
      await expect(
        page.getByTestId("responsive-table-desktop").first(),
      ).toBeHidden();
    }
  });
});

test.describe("konfigurasi organizer", () => {
  test("grid kategori 1 kolom di mobile dan 3 di desktop", async ({
    page,
  }) => {
    await login(page, MF_USERS.owner);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/org/event/mf-event/kategori");

    const form = page.locator("form", { hasText: "Tambah kelas" });
    await expect(form).toBeVisible();
    const mobileCols = await form.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    );
    expect(mobileCols).toBe(1);

    const classDetails = page
      .locator("section", { hasText: "Kelas tanding" })
      .locator("details")
      .first();
    await expect(classDetails).toBeVisible();
    await expect(classDetails).toHaveAttribute("open", "");
    await classDetails.locator("summary").click();
    await expect(classDetails).not.toHaveAttribute("open", "");
    await expect(classDetails.locator('input[name="name"]')).toBeHidden();

    await page.setViewportSize({ width: 1024, height: 900 });
    await page.reload();
    const desktopCols = await page
      .locator("form", { hasText: "Tambah kelas" })
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      );
    expect(desktopCols).toBe(3);
  });
});

test.describe("verifikasi organizer", () => {
  test("detail verifikasi, ekspor, dan audit ramah mobile", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await login(page, MF_USERS.owner);

    for (const path of [
      "/org/event/mf-event/verifikasi/mf-sub",
      "/org/event/mf-event/ekspor",
      "/org/event/mf-event/audit",
    ]) {
      await page.goto(path);
      const padding = await page
        .locator('main, [data-testid="page-container"]')
        .last()
        .evaluate((el) => getComputedStyle(el).paddingLeft);
      expect(padding, path).toBe("16px");
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
        path,
      ).toBeLessThanOrEqual(1);
    }
  });
});

test.describe("platform", () => {
  test("dashboard dan daftar penyelenggara ramah mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, MF_USERS.admin);

    await page.goto("/platform");
    const stats = page.locator('main, [data-testid="page-container"]').last().locator("div.grid").first();
    const cols = await stats.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
    );
    expect(cols).toBe(2);

    await page.goto("/platform/penyelenggara");
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeHidden();
  });
});

test.describe("detail platform", () => {
  test("detail penyelenggara dan audit ramah mobile", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await login(page, MF_USERS.admin);

    await page.goto("/platform/penyelenggara/mf-org");
    await expect(
      page.getByTestId("responsive-table-mobile").first(),
    ).toBeVisible();
    await expect(
      page.getByTestId("responsive-table-desktop").first(),
    ).toBeHidden();

    const viewportWidth = await page.evaluate(
      () => document.documentElement.clientWidth,
    );
    for (const input of await page.locator('input[name="reason"]').all()) {
      const box = await input.boundingBox();
      expect(box).not.toBeNull();
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
        viewportWidth,
      );
    }
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);

    await page.goto("/platform/audit");
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const scrollable = await page
      .locator("div.overflow-x-auto")
      .first()
      .evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(scrollable).toBe(true);
  });
});

const SWEEP_WIDTHS = [320, 360, 390, 414, 768];

test.describe("sapuan semua peran", () => {
  test("anonim tanpa overflow di semua lebar", async ({ page }) => {
    test.setTimeout(300_000);
    const paths = [
      "/",
      "/event",
      "/event/mf-event",
      "/cara-daftar",
      "/masuk",
      "/daftar",
      "/daftar-penyelenggara",
    ];
    for (const width of SWEEP_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await noHorizontalScroll(page, path);
      }
    }
  });

  test("pendaftar tanpa overflow di semua lebar", async ({ page }) => {
    test.setTimeout(300_000);
    const paths = [
      "/akun",
      "/akun/atlet",
      "/akun/atlet/baru",
      "/akun/pendaftaran",
      "/akun/password",
      `/event/${MF_EVENT_SLUG}/daftar`,
    ];
    await login(page, MF_USERS.reg);
    for (const width of SWEEP_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await noHorizontalScroll(page, path);
      }
    }
  });

  test("organizer tanpa overflow di semua lebar", async ({ page }) => {
    test.setTimeout(300_000);
    const paths = [
      "/org",
      "/org/event",
      "/org/event/baru",
      `/org/event/${MF_EVENT_SLUG}`,
      `/org/event/${MF_EVENT_SLUG}/kategori`,
      `/org/event/${MF_EVENT_SLUG}/verifikasi`,
      `/org/event/${MF_EVENT_SLUG}/audit`,
      "/org/profil",
      "/org/staf",
    ];
    await login(page, MF_USERS.owner);
    for (const width of SWEEP_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await noHorizontalScroll(page, path);
      }
    }
  });

  test("platform admin tanpa overflow di semua lebar", async ({ page }) => {
    test.setTimeout(300_000);
    const paths = [
      "/platform",
      "/platform/penyelenggara",
      "/platform/penyelenggara/mf-org",
      "/platform/audit",
    ];
    await login(page, MF_USERS.admin);
    for (const width of SWEEP_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of paths) {
        await noHorizontalScroll(page, path);
      }
    }
  });

  test("landscape 640x360 tanpa overflow", async ({ page }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 640, height: 360 });
    for (const path of [
      "/",
      "/event",
      "/event/mf-event",
      "/cara-daftar",
      "/masuk",
      "/daftar",
      "/daftar-penyelenggara",
    ]) {
      await noHorizontalScroll(page, path);
    }

    await login(page, MF_USERS.owner);
    await page.setViewportSize({ width: 640, height: 360 });
    await noHorizontalScroll(page, "/org/event");
  });
});

test.describe("regresi desktop", () => {
  test("nav dan tabel desktop tetap di 1024px", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });

    await page.goto("/event");
    await expect(page.getByTestId("mobile-nav-toggle")).toBeHidden();
    await expect(page.getByRole("link", { name: "Beranda" })).toBeVisible();

    const tables: Array<{ user: string; path: string }> = [
      { user: MF_USERS.reg, path: "/akun/atlet" },
      { user: MF_USERS.owner, path: "/org/event" },
      { user: MF_USERS.admin, path: "/platform/penyelenggara" },
    ];
    for (const { user, path } of tables) {
      await login(page, user);
      await page.goto(path);
      await expect(
        page.getByTestId("responsive-table-desktop").first(),
      ).toBeVisible();
      await expect(
        page.getByTestId("responsive-table-mobile").first(),
      ).toBeHidden();
    }
  });

  test("lebar konten dan kolom desktop tidak berubah", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 900 });

    await page.goto("/");
    const hero = page.locator("h1").first();
    expect(await hero.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      "60px",
    );
    expect(
      await page
        .locator('main, [data-testid="page-container"]')
        .last()
        .evaluate((el) => getComputedStyle(el).maxWidth),
    ).toBe("896px");

    await login(page, MF_USERS.reg);
    await page.goto("/akun/password");
    expect(
      await page
        .locator('main, [data-testid="page-container"]')
        .last()
        .evaluate((el) => getComputedStyle(el).maxWidth),
    ).toBe("576px");

    await login(page, MF_USERS.admin);
    await page.goto("/platform/penyelenggara/mf-org");
    expect(
      await page
        .locator('main, [data-testid="page-container"]')
        .last()
        .evaluate((el) => getComputedStyle(el).maxWidth),
    ).toBe("1024px");
    await expect(
      page.getByRole("columnheader", { name: "Username" }),
    ).toBeVisible();
    const memberRow = page
      .getByTestId("responsive-table-desktop")
      .locator("tbody tr", { hasText: "mf.owner" })
      .first();
    await expect(memberRow.locator("td").nth(1)).toHaveText("mf.owner");

    await page.goto("/platform/penyelenggara");
    await expect(page.getByRole("columnheader", { name: "Slug" })).toBeVisible();
    const organizerRow = page
      .getByTestId("responsive-table-desktop")
      .locator("tbody tr", { hasText: "mf-organizer" })
      .first();
    await expect(organizerRow.locator("td").nth(1)).toHaveText("mf-organizer");
  });
});
