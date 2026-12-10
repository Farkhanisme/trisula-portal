/**
 * Gabungkan slide detail dan narasi menjadi video MP4 versi lengkap.
 *
 *   bun scripts/tutorial/build-video-detail.ts
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DETAIL_SEGMENTS } from "./segments-detail";

const ROOT = "/tmp/opencode/tutorial";
const DETAIL = true;
const OUT_DIR = "docs/tutorial";

type Duration = { id: string; audio: number; segment: number };
const durations: Duration[] = JSON.parse(
  fs.readFileSync(path.join(ROOT, "durations-detail.json"), "utf8"),
);
const byId = new Map(durations.map((item) => [item.id, item]));

const modes = {
  desktop: { width: 1920, height: 1080, file: "daftar-atlet-desktop-detail.mp4" },
  mobile: { width: 1080, height: 1920, file: "daftar-atlet-mobile-detail.mp4" },
} as const;

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const [mode, spec] of Object.entries(modes)) {
  const segDir = path.join(ROOT, "detail-segments", mode);
  fs.rmSync(segDir, { recursive: true, force: true });
  fs.mkdirSync(segDir, { recursive: true });

  const list: string[] = [];

  for (const segment of DETAIL_SEGMENTS) {
    const timing = byId.get(segment.id);
    if (!timing) throw new Error(`Durasi ${segment.id} tidak ada`);

    const slide = path.join(ROOT, "detail-slides", mode, `${segment.id}.png`);
    const audio = path.join(ROOT, "detail-audio", `${segment.id}.mp3`);
    const out = path.join(segDir, `${segment.id}.mp4`);
    const duration = timing.segment.toFixed(3);
    const fadeOutStart = Math.max(timing.segment - 0.4, 0).toFixed(3);

    execFileSync("ffmpeg", [
      "-y",
      "-loop",
      "1",
      "-framerate",
      "30",
      "-i",
      slide,
      "-i",
      audio,
      "-filter_complex",
      [
        `[0:v]scale=${spec.width}:${spec.height},fade=t=in:st=0:d=0.35,fade=t=out:st=${fadeOutStart}:d=0.4,format=yuv420p[v]`,
        `[1:a]adelay=500|500,apad=pad_dur=0.8,atrim=0:${duration},aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo[a]`,
      ].join(";"),
      "-map",
      "[v]",
      "-map",
      "[a]",
      "-t",
      duration,
      "-r",
      "30",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "20",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      out,
    ]);

    list.push(`file '${out}'`);
    console.log(`${mode} ${segment.id} ${duration}s`);
  }

  const listFile = path.join(segDir, "list.txt");
  fs.writeFileSync(listFile, `${list.join("\n")}\n`);

  const target = path.join(OUT_DIR, spec.file);
  execFileSync("ffmpeg", [
    "-y",
    "-f",
    "concat",
    "-safe",
    "0",
    "-i",
    listFile,
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-af",
    "loudnorm=I=-16:TP=-1.5:LRA=11",
    "-movflags",
    "+faststart",
    target,
  ]);

  const probe = execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration,size",
    "-of",
    "json",
    target,
  ]);
  console.log(`selesai ${target}: ${probe.toString().replace(/\s+/g, " ")}`);
}
