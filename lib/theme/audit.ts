const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIX =
  "bg|text|border|ring|divide|from|via|to|fill|stroke|shadow|outline|decoration|placeholder|accent|caret";

const PATTERN = new RegExp(
  `\\b(?:${PREFIX})(?:-[trblxyse])?-(?:(?:${PALETTE})(?:-\\d{2,3})?|white|black)(?:\\/\\d+)?\\b`,
  "g",
);

export function findLiteralColors(source: string): string[] {
  return source.match(PATTERN) ?? [];
}
