import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

type RGB = [number, number, number];
type ParsedColor = { rgb: RGB; alpha: number };
type ThemeBlock = Record<string, string>;

const MIN_RATIO = 4.5;

function parseBlock(css: string, selector: string): ThemeBlock {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`Missing CSS block for ${selector}`);

  const block: ThemeBlock = {};
  for (const line of match[1].split(/\r?\n/)) {
    const declaration = line.match(/^\s*(--[\w-]+)\s*:\s*([^;]+);\s*$/);
    if (declaration) block[declaration[1]] = declaration[2].trim();
  }
  return block;
}

function parseColor(value: string): ParsedColor {
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let digits = hex[1];
    if (digits.length === 3) {
      digits = digits
        .split("")
        .map((digit) => digit + digit)
        .join("");
    }
    return {
      rgb: [0, 2, 4].map((offset) =>
        Number.parseInt(digits.slice(offset, offset + 2), 16),
      ) as RGB,
      alpha: 1,
    };
  }

  const functional = value.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i,
  );
  if (functional) {
    return {
      rgb: [
        Number(functional[1]),
        Number(functional[2]),
        Number(functional[3]),
      ],
      alpha: functional[4] === undefined ? 1 : Number(functional[4]),
    };
  }

  throw new Error(`Unsupported color value: ${value}`);
}

function token(block: ThemeBlock, name: string): ParsedColor {
  const value = block[`--${name}`];
  if (!value) throw new Error(`Missing token --${name}`);
  return parseColor(value);
}

function channelLuminance(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance([red, green, blue]: RGB): number {
  return (
    0.2126 * channelLuminance(red) +
    0.7152 * channelLuminance(green) +
    0.0722 * channelLuminance(blue)
  );
}

function composite(foreground: ParsedColor, background: RGB): RGB {
  return foreground.rgb.map(
    (channel, index) =>
      channel * foreground.alpha + background[index] * (1 - foreground.alpha),
  ) as RGB;
}

function contrastRatio(a: RGB, b: RGB): number {
  const first = luminance(a);
  const second = luminance(b);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
const themes: Record<"light" | "dark", ThemeBlock> = {
  light: parseBlock(css, ":root"),
  dark: parseBlock(css, ".dark"),
};

const STATUS_TONES = ["success", "warning", "danger", "info"] as const;

function solidOverSurface(block: ThemeBlock, name: string): RGB {
  const surface = token(block, "surface");
  return composite(token(block, name), composite(surface, [255, 255, 255]));
}

function checksFor(block: ThemeBlock): Array<{
  label: string;
  foreground: RGB;
  background: RGB;
}> {
  const surface = token(block, "surface").rgb;
  return [
    {
      label: "foreground on background",
      foreground: token(block, "foreground").rgb,
      background: token(block, "background").rgb,
    },
    {
      label: "foreground on surface",
      foreground: token(block, "foreground").rgb,
      background: token(block, "surface").rgb,
    },
    {
      label: "muted on background",
      foreground: token(block, "muted").rgb,
      background: token(block, "background").rgb,
    },
    {
      label: "muted on surface",
      foreground: token(block, "muted").rgb,
      background: surface,
    },
    {
      label: "primary-text on background",
      foreground: token(block, "primary-text").rgb,
      background: token(block, "background").rgb,
    },
    {
      label: "primary-text on surface",
      foreground: token(block, "primary-text").rgb,
      background: surface,
    },
    {
      label: "primary-text on primary-soft",
      foreground: token(block, "primary-text").rgb,
      background: solidOverSurface(block, "primary-soft"),
    },
    {
      label: "muted on primary-soft",
      foreground: token(block, "muted").rgb,
      background: solidOverSurface(block, "primary-soft"),
    },
    {
      label: "primary-foreground on primary-button",
      foreground: token(block, "primary-foreground").rgb,
      background: token(block, "primary-button").rgb,
    },
    ...STATUS_TONES.map((tone) => ({
      label: `${tone}-foreground on ${tone}-soft`,
      foreground: token(block, `${tone}-foreground`).rgb,
      background: solidOverSurface(block, `${tone}-soft`),
    })),
    {
      label: "accent-2 on background",
      foreground: token(block, "accent-2").rgb,
      background: token(block, "background").rgb,
    },
    {
      label: "accent-2 on surface",
      foreground: token(block, "accent-2").rgb,
      background: surface,
    },
    {
      label: "foreground on surface-elevated",
      foreground: token(block, "foreground").rgb,
      background: token(block, "surface-elevated").rgb,
    },
    {
      label: "muted on surface-elevated",
      foreground: token(block, "muted").rgb,
      background: token(block, "surface-elevated").rgb,
    },
    {
      label: "foreground on glass over background",
      foreground: token(block, "foreground").rgb,
      background: composite(token(block, "glass"), token(block, "background").rgb),
    },
    {
      label: "muted on glass over background",
      foreground: token(block, "muted").rgb,
      background: composite(token(block, "glass"), token(block, "background").rgb),
    },
    {
      label: "foreground on glass-strong over background",
      foreground: token(block, "foreground").rgb,
      background: composite(token(block, "glass-strong"), token(block, "background").rgb),
    },
  ];
}

for (const mode of ["light", "dark"] as const) {
  for (const check of checksFor(themes[mode])) {
    test(`${mode}: ${check.label} meets WCAG AA`, () => {
      const ratio = contrastRatio(check.foreground, check.background);
      expect(ratio).toBeGreaterThanOrEqual(MIN_RATIO);
    });
  }
}

function walk(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (entry.isFile() && /\.tsx?$/.test(entry.name)) files.push(full);
  }
  return files.sort();
}

test("no solid bg-primary paired with text-primary-foreground in UI source", () => {
  const roots = ["components/ui", "app"].map((dir) => path.join(process.cwd(), dir));
  const offenders: string[] = [];

  for (const file of roots.flatMap(walk)) {
    const source = readFileSync(file, "utf8");
    const strings = [
      ...source.matchAll(/"([^"\\]|\\.)*"/g),
      ...source.matchAll(/'([^'\\]|\\.)*'/g),
      ...source.matchAll(/`([^`\\]|\\.)*`/gs),
    ].map((match) => match[0]);

    for (const value of strings) {
      if (!value.includes("text-primary-foreground")) continue;
      // Bare bg-primary token only (excludes bg-primary-button/soft/text/hover and opacity variants).
      if (/(?<![-a-zA-Z])bg-primary(?![-/a-zA-Z0-9])/.test(value)) {
        offenders.push(`${path.relative(process.cwd(), file)}: ${value}`);
      }
    }
  }

  expect(offenders).toEqual([]);
});
