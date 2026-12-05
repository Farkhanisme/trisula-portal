const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIX =
  "bg|text|border|ring|divide|from|via|to|fill|stroke|shadow|outline|decoration|placeholder|accent|caret";

const LITERAL_PALETTE = `\\b(?:${PREFIX})(?:-[trblxyse])?-(?:(?:${PALETTE})(?:-\\d{2,3})?|white|black)(?:\\/\\d+)?\\b`;

const COLOR_FUNCTION = "rgba?\\(|hsla?\\(|oklch\\(|oklab\\(|lab\\(|lch\\(|color\\(";
const ARBITRARY_COLOR = `\\b(?:${PREFIX})(?:-[trblxyse])?-\\[(?:#|${COLOR_FUNCTION})[^\\]]*\\]`;

const PATTERN = new RegExp(
  `(?:${LITERAL_PALETTE})|(?:${ARBITRARY_COLOR})`,
  "g",
);

export function findLiteralColors(source: string): string[] {
  return source.match(PATTERN) ?? [];
}
