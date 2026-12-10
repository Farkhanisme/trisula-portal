/**
 * Narasi TTS + subtitle untuk video tutorial versi lengkap.
 *
 *   bun scripts/tutorial/tts-detail.ts
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DETAIL_SEGMENTS } from "./segments-detail";

const AUDIO_DIR = "/tmp/opencode/tutorial/detail-audio";
const LEAD = 0.5;
const TAIL = 0.7;
const VOICE = process.env.TUTORIAL_VOICE ?? "id-ID-GadisNeural";

fs.mkdirSync(AUDIO_DIR, { recursive: true });

function duration(file: string): number {
  const out = execFileSync("ffprobe", [
    "-v",
    "error",
    "-show_entries",
    "format=duration",
    "-of",
    "default=noprint_wrappers=1:nokey=1",
    file,
  ]);
  return Number.parseFloat(String(out).trim());
}

function timestamp(seconds: number): string {
  const ms = Math.round((seconds % 1) * 1000);
  const total = Math.floor(seconds);
  const s = total % 60;
  const m = Math.floor(total / 60) % 60;
  const h = Math.floor(total / 3600);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

const durations: Array<{ id: string; audio: number; segment: number }> = [];
const srt: string[] = [];
let cursor = 0;

for (const [index, segment] of DETAIL_SEGMENTS.entries()) {
  const file = path.join(AUDIO_DIR, `${segment.id}.mp3`);
  execFileSync("uvx", [
    "edge-tts",
    "--voice",
    VOICE,
    "--rate=+4%",
    "--text",
    segment.narration,
    "--write-media",
    file,
  ]);
  const audio = duration(file);
  durations.push({ id: segment.id, audio, segment: LEAD + audio + TAIL });

  srt.push(String(index + 1));
  srt.push(
    `${timestamp(cursor + LEAD)} --> ${timestamp(cursor + LEAD + audio)}`,
  );
  srt.push(segment.narration);
  srt.push("");

  cursor += LEAD + audio + TAIL;
  console.log(`${segment.id} ${audio.toFixed(2)}s`);
}

fs.writeFileSync(
  "/tmp/opencode/tutorial/durations-detail.json",
  JSON.stringify(durations, null, 2),
);
fs.mkdirSync("docs/tutorial", { recursive: true });
fs.writeFileSync(
  "docs/tutorial/daftar-atlet-detail.srt",
  `${srt.join("\n")}\n`,
);

const markdown: string[] = [
  "# Narasi Video Tutorial Pendaftaran Atlet (Versi Lengkap)",
  "",
  "Suara: `id-ID-GadisNeural` (edge-tts), kecepatan +4%.",
  "",
];
let markdownCursor = 0;
for (const segment of DETAIL_SEGMENTS) {
  const timing = durations.find((item) => item.id === segment.id)!;
  markdown.push(
    `## ${segment.id} — ${segment.title}`,
    "",
    `Waktu: ${timestamp(markdownCursor).slice(0, 8)}`,
    "",
    segment.narration,
    "",
  );
  markdownCursor += timing.segment;
}
fs.writeFileSync("docs/tutorial/narasi-detail.md", `${markdown.join("\n")}\n`);
console.log(`Total ${cursor.toFixed(1)}s, subtitle dan narasi detail ditulis.`);
