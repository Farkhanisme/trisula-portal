import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { findLiteralColors } from "../lib/theme/audit";

const DEFAULT_PATHS = ["app", "components"];

function walk(target: string, files: string[]): void {
  const info = statSync(target);
  if (info.isDirectory()) {
    for (const entry of readdirSync(target)) {
      walk(path.join(target, entry), files);
    }
    return;
  }
  if (info.isFile() && (target.endsWith(".tsx") || target.endsWith(".ts"))) {
    files.push(target);
  }
}

const roots = process.argv.slice(2);
const targets = roots.length > 0 ? roots : DEFAULT_PATHS;

const missing = targets.filter((target) => !existsSync(target));
if (missing.length > 0) {
  for (const target of missing) {
    console.error(`Path not found: ${target}`);
  }
  process.exit(2);
}

const files: string[] = [];
for (const target of targets) {
  walk(target, files);
}

let findings = 0;
for (const file of files.sort()) {
  const relative = path.relative(process.cwd(), file) || file;
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    const matches = findLiteralColors(line);
    if (matches.length > 0) {
      findings += 1;
      console.log(`${relative}:${index + 1}: [${matches.join(", ")}]`);
    }
  });
}

if (findings > 0) {
  console.error(`Found ${findings} line(s) with literal palette colors.`);
  process.exit(1);
}

console.log("No literal palette colors found.");
