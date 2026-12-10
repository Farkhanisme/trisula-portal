/**
 * Render slide detail (dengan anotasi target) untuk video tutorial lengkap.
 *
 *   bun scripts/tutorial/render-detail.ts
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { DETAIL_SEGMENTS, type DetailSegment } from "./segments-detail";

const SHOTS = "/tmp/opencode/tutorial/detail-shots";
const OUT = "/tmp/opencode/tutorial/detail-slides";
const TARGETS = JSON.parse(
  fs.readFileSync("/tmp/opencode/tutorial/detail-targets.json", "utf8"),
) as Record<string, Record<string, { x: number; y: number; w: number; h: number } | null>>;

const STEP_TOTAL = DETAIL_SEGMENTS.filter((segment) => segment.kind === "step").length;

type Geo = { clipW: number; clipH: number; zoom: number; ox: number; oy: number };

function geo(mode: string): Geo {
  if (mode === "desktop") {
    return { clipW: 1080, clipH: 608, zoom: 1, ox: 0.5, oy: 0.42 };
  }
  return { clipW: 590, clipH: 1277, zoom: 1, ox: 0.5, oy: 0.42 };
}

const FOCUSED = new Set([
  "05", "06", "07", "08", "09", "10", "11", "12",
  "13", "14", "15", "16", "17", "18", "19", "20", "21", "22", "23",
]);
const SOFT = new Set(["02", "03", "04"]);

function zoomFor(segment: DetailSegment, mode: string): number {
  if (mode !== "desktop") return 1;
  const target = TARGETS[mode]?.[segment.id];
  const nearBottom = target ? target.y + target.h / 2 > 0.8 : false;
  if (nearBottom) return 1;
  if (FOCUSED.has(segment.id)) return 1.72;
  if (SOFT.has(segment.id)) return 1.3;
  return 1;
}

function imageData(mode: string, id: string): string {
  const file = path.join(SHOTS, mode, `${id}.png`);
  return `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
}

function annotation(segment: DetailSegment, mode: string) {
  const target = TARGETS[mode]?.[segment.id];
  if (!target || !segment.action) return { ring: "" };
  const { clipW, clipH, zoom, ox, oy } = geo(mode);
  const z = zoomFor(segment, mode);
  const px = (n: number) => Math.round(n * 100) / 100;

  // Ring lives inside the zoomed layer, in pre-transform coordinates.
  const ringLeft = px(target.x * clipW);
  const ringTop = px(target.y * clipH);
  const ringW = px(target.w * clipW);
  const ringH = px(target.h * clipH);

  return {
    ring: `<span class="ring" style="left:${ringLeft}px;top:${ringTop}px;width:${ringW}px;height:${ringH}px"></span>`,
  };
}

function baseStyles(mode: string) {
  const desktop = mode === "desktop";
  return `
  *{box-sizing:border-box;margin:0;padding:0}
  :root{--gold:#f0b429;--ink:#e9eef7;--muted:#93a1b8}
  body{width:${desktop ? 1920 : 1080}px;height:${desktop ? 1080 : 1920}px;overflow:hidden;
    font-family:'Inter',sans-serif;color:var(--ink);
    background:
      radial-gradient(${desktop ? "1100px 620px" : "900px 900px"} at 8% -12%, rgba(240,180,41,.18), transparent 62%),
      radial-gradient(${desktop ? "900px 520px" : "800px 800px"} at 108% 112%, rgba(37,99,235,.22), transparent 60%),
      linear-gradient(155deg,#0a1020 0%,#111a2e 58%,#0a1424 100%);
    padding:${desktop ? 64 : 56}px;position:relative}
  .brand{display:flex;align-items:center;gap:${desktop ? 16 : 18}px;position:relative;z-index:2}
  .mark{width:${desktop ? 26 : 34}px;height:${desktop ? 26 : 34}px;background:var(--gold);
    transform:rotate(45deg);border-radius:${desktop ? 5 : 7}px;box-shadow:0 0 40px rgba(240,180,41,.5)}
  .brand-name{font-family:'Space Grotesk',sans-serif;font-weight:700;letter-spacing:.34em;
    font-size:${desktop ? 20 : 28}px;color:#fff}
  .brand-name span{color:var(--gold);font-weight:500;letter-spacing:.22em}
  .layout{position:relative;z-index:2;display:grid;
    grid-template-columns:${desktop ? "540px 1fr" : "1fr"};gap:${desktop ? 52 : 30}px;
    align-items:center;height:${desktop ? 860 : 1660}px;margin-top:${desktop ? 8 : 6}px}
  .eyebrow{font-size:${desktop ? 20 : 28}px;font-weight:600;letter-spacing:.28em;color:var(--gold);
    text-transform:uppercase;margin-bottom:${desktop ? 20 : 22}px}
  .eyebrow span{color:var(--muted);letter-spacing:.18em;font-weight:500}
  .title{font-family:'Space Grotesk',sans-serif;font-weight:700;line-height:1.05;
    font-size:${desktop ? 70 : 78}px;letter-spacing:-.02em;margin-bottom:${desktop ? 22 : 24}px}
  .caption{font-size:${desktop ? 26 : 32}px;line-height:1.42;color:var(--muted);max-width:${desktop ? 470 : 940}px}
  .progress{margin-top:${desktop ? 40 : 36}px;display:flex;align-items:center;gap:18px}
  .progress-track{display:flex;gap:${desktop ? 5 : 9}px}
  .progress-track span{width:${desktop ? 18 : 30}px;height:${desktop ? 6 : 8}px;border-radius:999px;
    background:rgba(147,161,184,.22)}
  .progress-track span.on{background:var(--gold);box-shadow:0 0 16px rgba(240,180,41,.45)}
  .progress-label{font-size:${desktop ? 16 : 24}px;color:var(--muted);letter-spacing:.14em;white-space:nowrap}
  .shot{display:flex;justify-content:center;align-items:center}
  .shot-frame{position:relative;padding:${desktop ? 10 : 12}px;border-radius:${desktop ? 28 : 42}px;
    background:linear-gradient(145deg,rgba(240,180,41,.45),rgba(240,180,41,.06) 40%,rgba(147,161,184,.15));
    box-shadow:0 ${desktop ? 40 : 50}px ${desktop ? 90 : 100}px rgba(0,0,0,.55),0 0 0 1px rgba(240,180,41,.14)}
  .shot-clip{position:relative;overflow:hidden;border-radius:${desktop ? 20 : 32}px;
    width:${desktop ? 1080 : 590}px;height:${desktop ? 608 : 1277}px;background:#f7f8fa}
  .shot-layer{position:relative;width:100%;height:100%;transform-origin:50% 42%}
  .shot-layer img{display:block;width:100%;height:100%;object-fit:cover;object-position:top center}
  .ring{position:absolute;border:${desktop ? 4 : 6}px solid var(--gold);border-radius:${desktop ? 12 : 18}px;
    box-shadow:0 0 ${desktop ? 26 : 34}px rgba(240,180,41,.75),inset 0 0 24px rgba(240,180,41,.28);
    pointer-events:none}
  .action{display:inline-flex;align-items:center;width:fit-content;margin-top:${desktop ? 26 : 26}px;
    background:var(--gold);color:#0a1020;font-weight:700;font-size:${desktop ? 22 : 30}px;
    padding:${desktop ? "10px 18px" : "13px 22px"};border-radius:999px;
    box-shadow:0 16px 40px rgba(240,180,41,.28);letter-spacing:.01em}
  .foot{position:absolute;bottom:${desktop ? 38 : 42}px;right:${desktop ? 64 : 56}px;z-index:2;
    font-size:${desktop ? 16 : 23}px;letter-spacing:.18em;color:rgba(147,161,184,.75);text-transform:uppercase}
  .hero{display:flex;flex-direction:column;justify-content:space-between;padding:${desktop ? 84 : 100}px}
  .hero-glow{position:absolute;inset:0;background:radial-gradient(${desktop ? "700px 700px" : "620px 620px"} at 50% 42%, rgba(240,180,41,.2), transparent 68%)}
  .hero .brand{justify-content:center}
  .hero-body{position:relative;z-index:2;text-align:center;display:flex;flex-direction:column;align-items:center;gap:${desktop ? 22 : 30}px}
  .hero-title{font-family:'Space Grotesk',sans-serif;font-weight:700;
    font-size:${desktop ? 96 : 86}px;line-height:1.05;letter-spacing:-.03em;max-width:${desktop ? 1250 : 940}px}
  .hero-caption{font-size:${desktop ? 28 : 34}px;color:var(--muted);max-width:${desktop ? 900 : 850}px;line-height:1.4}
  .cta{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:${desktop ? 28 : 36}px;
    color:#0a1020;background:var(--gold);padding:${desktop ? "17px 32px" : "22px 38px"};border-radius:999px;
    box-shadow:0 18px 50px rgba(240,180,41,.25)}
  .hero-foot{position:relative;z-index:2;text-align:center;color:rgba(147,161,184,.8);
    font-size:${desktop ? 18 : 24}px;letter-spacing:.2em;text-transform:uppercase}
  `;
}

function slide(segment: DetailSegment, mode: string) {
  const desktop = mode === "desktop";
  const brand = `<div class="brand"><span class="mark"></span><span class="brand-name">TRISULA <span>NAVATARA</span></span></div>`;

  if (segment.kind !== "step") {
    const outro = segment.kind === "outro";
    return `<!doctype html><html lang="id"><head><meta charset="utf-8" />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
    <style>${baseStyles(mode)}</style></head>
    <body class="hero"><div class="hero-glow"></div>${brand}
      <div class="hero-body">
        <p class="eyebrow">${outro ? "SELESAI" : "PANDUAN LENGKAP"}</p>
        <h1 class="hero-title">${segment.title}</h1>
        <p class="hero-caption">${segment.caption}</p>
        ${outro ? '<div class="cta">trisula-portal.vercel.app</div>' : ""}
      </div>
      <p class="hero-foot">Portal Pendaftaran Trisula Navatara</p>
    </body></html>`;
  }

  const progress = `<div class="progress"><div class="progress-track">${Array.from(
    { length: STEP_TOTAL },
    (_, index) => `<span class="${index + 1 <= Number(segment.step) ? "on" : ""}"></span>`,
  ).join("")}</div><span class="progress-label">${segment.step} / ${STEP_TOTAL}</span></div>`;

  return `<!doctype html><html lang="id"><head><meta charset="utf-8" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>${baseStyles(mode)}</style></head>
  <body class="step">
    ${brand}
    <main class="layout">
      <section class="copy">
        <p class="eyebrow">LANGKAH ${segment.step} <span>DARI ${STEP_TOTAL}</span></p>
        <h1 class="title">${segment.title}</h1>
        <p class="caption">${segment.caption}</p>
        ${segment.action ? `<p class="action">▶ ${segment.action}</p>` : ""}
        ${progress}
      </section>
      <section class="shot">
        <div class="shot-frame">
          <div class="shot-clip">
            <div class="shot-layer" style="transform:scale(${zoomFor(segment, mode)})">
              <img alt="" src="${imageData(mode, segment.id)}" />
              ${annotation(segment, mode).ring}
            </div>
          </div>
        </div>
      </section>
    </main>
    <p class="foot">trisula-portal.vercel.app</p>
  </body></html>`;
}

async function main() {
  const browser = await chromium.launch();
  for (const mode of ["desktop", "mobile"] as const) {
    const dir = path.join(OUT, mode);
    fs.mkdirSync(dir, { recursive: true });
    const desktop = mode === "desktop";
    const context = await browser.newContext({
      viewport: desktop ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    for (const segment of DETAIL_SEGMENTS) {
      await page.setContent(slide(segment, mode), { waitUntil: "load" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([
          document.fonts.load("700 72px 'Space Grotesk'"),
          document.fonts.load("400 28px 'Inter'"),
          document.fonts.load("600 20px 'Inter'"),
        ]);
      });
      await page.waitForTimeout(220);
      await page.screenshot({ path: path.join(dir, `${segment.id}.png`) });
      console.log(`detail slide ${mode}/${segment.id}`);
    }
    await context.close();
  }
  await browser.close();
}

await main();
