/**
 * Render slide PNG untuk video tutorial dari screenshot aplikasi.
 *
 *   bun scripts/tutorial/render-slides.ts
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { SEGMENTS, type TutorialSegment } from "./segments";

const SHOTS = "/tmp/opencode/tutorial/shots";
const OUT = "/tmp/opencode/tutorial/slides";

const STEP_TOTAL = SEGMENTS.filter((segment) => segment.kind === "step").length;

function imageData(mode: string, name: string | null): string | null {
  if (!name) return null;
  const file = path.join(SHOTS, mode, `${name}.png`);
  return `data:image/png;base64,${fs.readFileSync(file).toString("base64")}`;
}

function chrome(segment: TutorialSegment, mode: string, image: string | null) {
  const desktop = mode === "desktop";
  const isCover = segment.kind === "cover";
  const isOutro = segment.kind === "outro";

  const brand = `
    <div class="brand">
      <span class="mark"></span>
      <span class="brand-name">TRISULA <span>NAVATARA</span></span>
    </div>`;

  if (isCover || isOutro) {
    return `<!doctype html><html lang="id"><head><meta charset="utf-8" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
    <style>${baseStyles(desktop)}</style></head>
    <body class="hero">
      <div class="hero-glow"></div>
      ${brand}
      <div class="hero-body">
        <p class="eyebrow">${isCover ? "PANDUAN PENDAFTAR" : "MULAI SEKARANG"}</p>
        <h1 class="hero-title">${segment.title}</h1>
        <p class="hero-caption">${segment.caption}</p>
        ${isOutro ? '<div class="cta">trisula-portal.vercel.app</div>' : ""}
      </div>
      <p class="hero-foot">Portal Pendaftaran Trisula Navatara</p>
    </body></html>`;
  }

  return `<!doctype html><html lang="id"><head><meta charset="utf-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet" />
  <style>${baseStyles(desktop)}</style></head>
  <body class="${desktop ? "step desktop" : "step mobile"}">
    <div class="grain"></div>
    ${brand}
    <main class="layout">
      <section class="copy">
        <p class="eyebrow">LANGKAH ${segment.step} <span>DARI ${STEP_TOTAL}</span></p>
        <h1 class="title">${segment.title}</h1>
        <p class="caption">${segment.caption}</p>
        ${progress(segment)}
      </section>
      <section class="shot">
        <div class="shot-frame">
          <div class="shot-clip">
            <img alt="" class="${zoomClass(segment, desktop)}" src="${image}" />
          </div>
        </div>
      </section>
    </main>
    <p class="foot">trisula-portal.vercel.app</p>
  </body></html>`;
}

function zoomClass(segment: TutorialSegment, desktop: boolean) {
  if (!desktop) return "";
  const focused = new Set(["05", "06", "07", "08", "09", "10", "11", "12", "13"]);
  const soft = new Set(["02", "03", "04"]);
  if (focused.has(segment.id)) return "zoom";
  if (soft.has(segment.id)) return "zoom-soft";
  return "";
}

function progress(segment: TutorialSegment) {
  const current = Number(segment.step);
  return `<div class="progress"><div class="progress-track">${Array.from(
    { length: STEP_TOTAL },
    (_, index) => `<span class="${index + 1 <= current ? "on" : ""}"></span>`,
  ).join("")}</div><span class="progress-label">${current} / ${STEP_TOTAL}</span></div>`;
}

function baseStyles(desktop: boolean) {
  return `
  *{box-sizing:border-box;margin:0;padding:0}
  :root{
    --bg:#0a1020;--bg2:#111a2e;--gold:#f0b429;--gold-soft:rgba(240,180,41,.14);
    --ink:#e9eef7;--muted:#93a1b8;--line:rgba(240,180,41,.22);
  }
  body{
    width:${desktop ? 1920 : 1080}px;height:${desktop ? 1080 : 1920}px;overflow:hidden;
    font-family:'Inter',sans-serif;color:var(--ink);
    background:
      radial-gradient(${desktop ? "1100px 620px" : "900px 900px"} at 8% -12%, rgba(240,180,41,.18), transparent 62%),
      radial-gradient(${desktop ? "900px 520px" : "800px 800px"} at 108% 112%, rgba(37,99,235,.22), transparent 60%),
      linear-gradient(155deg,#0a1020 0%,#111a2e 58%,#0a1424 100%);
    padding:${desktop ? 64 : 56}px;
    position:relative;
  }
  .grain{position:absolute;inset:0;opacity:.35;background-image:
    linear-gradient(rgba(255,255,255,.028) 1px,transparent 1px),
    linear-gradient(90deg,rgba(255,255,255,.028) 1px,transparent 1px);
    background-size:${desktop ? 64 : 54}px ${desktop ? 64 : 54}px;pointer-events:none}
  .brand{display:flex;align-items:center;gap:${desktop ? 16 : 18}px;position:relative;z-index:2}
  .mark{width:${desktop ? 26 : 34}px;height:${desktop ? 26 : 34}px;background:var(--gold);
    transform:rotate(45deg);border-radius:${desktop ? 5 : 7}px;box-shadow:0 0 40px rgba(240,180,41,.5)}
  .brand-name{font-family:'Space Grotesk',sans-serif;font-weight:700;letter-spacing:.34em;
    font-size:${desktop ? 20 : 28}px;color:#fff}
  .brand-name span{color:var(--gold);font-weight:500;letter-spacing:.22em}
  .layout{position:relative;z-index:2;display:grid;
    grid-template-columns:${desktop ? "520px 1fr" : "1fr"};gap:${desktop ? 64 : 34}px;
    align-items:center;height:${desktop ? 860 : 1650}px;margin-top:${desktop ? 12 : 8}px}
  .eyebrow{font-size:${desktop ? 20 : 28}px;font-weight:600;letter-spacing:.28em;color:var(--gold);
    text-transform:uppercase;margin-bottom:${desktop ? 22 : 26}px}
  .eyebrow span{color:var(--muted);letter-spacing:.18em;font-weight:500}
  .title{font-family:'Space Grotesk',sans-serif;font-weight:700;line-height:1.04;
    font-size:${desktop ? 76 : 84}px;letter-spacing:-.02em;margin-bottom:${desktop ? 26 : 26}px}
  .caption{font-size:${desktop ? 28 : 34}px;line-height:1.4;color:var(--muted);max-width:${desktop ? 460 : 940}px}
  .progress{margin-top:${desktop ? 56 : 40}px;display:flex;align-items:center;gap:20px}
  .progress-track{display:flex;gap:${desktop ? 6 : 10}px}
  .progress-track span{width:${desktop ? 22 : 34}px;height:${desktop ? 6 : 8}px;border-radius:999px;
    background:rgba(147,161,184,.22)}
  .progress-track span.on{background:var(--gold);box-shadow:0 0 16px rgba(240,180,41,.45)}
  .progress-label{font-size:${desktop ? 16 : 24}px;color:var(--muted);letter-spacing:.16em;white-space:nowrap}
  .shot{display:flex;justify-content:center;align-items:center}
  .shot-frame{position:relative;padding:${desktop ? 10 : 12}px;border-radius:${desktop ? 28 : 42}px;
    background:linear-gradient(145deg,rgba(240,180,41,.4),rgba(240,180,41,.05) 40%,rgba(147,161,184,.15));
    box-shadow:0 ${desktop ? 40 : 50}px ${desktop ? 90 : 100}px rgba(0,0,0,.55),
      0 0 0 1px rgba(240,180,41,.12)}
  .shot-clip{overflow:hidden;border-radius:${desktop ? 20 : 32}px}
  .shot-frame img{display:block;border-radius:${desktop ? 20 : 32}px;
    width:${desktop ? 1080 : 590}px;height:${desktop ? 608 : 1277}px;object-fit:cover;object-position:top center;
    background:#f7f8fa;transition:none}
  .shot-frame img.zoom{transform:scale(1.72);transform-origin:50% 42%}
  .shot-frame img.zoom-soft{transform:scale(1.3);transform-origin:50% 38%}
  .foot{position:absolute;bottom:${desktop ? 40 : 44}px;right:${desktop ? 64 : 56}px;z-index:2;
    font-size:${desktop ? 16 : 24}px;letter-spacing:.18em;color:rgba(147,161,184,.75);text-transform:uppercase}
  .hero{display:flex;flex-direction:column;justify-content:space-between;padding:${desktop ? 84 : 100}px}
  .hero-glow{position:absolute;inset:0;background:
    radial-gradient(${desktop ? "700px 700px" : "600px 600px"} at 50% 42%, rgba(240,180,41,.2), transparent 68%);
    pointer-events:none}
  .hero .brand{justify-content:center}
  .hero-body{position:relative;z-index:2;text-align:center;display:flex;flex-direction:column;align-items:center;gap:${desktop ? 24 : 34}px}
  .hero-title{font-family:'Space Grotesk',sans-serif;font-weight:700;
    font-size:${desktop ? 118 : 104}px;line-height:1.03;letter-spacing:-.03em;max-width:${desktop ? 1200 : 920}px}
  .hero-caption{font-size:${desktop ? 30 : 36}px;color:var(--muted);max-width:${desktop ? 900 : 860}px;line-height:1.4}
  .eyebrow{font-size:${desktop ? 22 : 28}px}
  .cta{font-family:'Space Grotesk',sans-serif;font-weight:600;font-size:${desktop ? 30 : 38}px;
    color:#0a1020;background:var(--gold);padding:${desktop ? "18px 34px" : "24px 40px"};border-radius:999px;
    box-shadow:0 18px 50px rgba(240,180,41,.25)}
  .hero-foot{position:relative;z-index:2;text-align:center;color:rgba(147,161,184,.8);
    font-size:${desktop ? 18 : 24}px;letter-spacing:.2em;text-transform:uppercase}
  `;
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

    for (const segment of SEGMENTS) {
      const html = chrome(segment, mode, imageData(mode, segment.image));
      await page.setContent(html, { waitUntil: "load" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([
          document.fonts.load("700 72px 'Space Grotesk'"),
          document.fonts.load("400 28px 'Inter'"),
          document.fonts.load("600 20px 'Inter'"),
        ]);
      });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(dir, `${segment.id}.png`) });
      console.log(`slide ${mode}/${segment.id}`);
    }

    await context.close();
  }

  await browser.close();
}

await main();
