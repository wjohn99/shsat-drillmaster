export type AsciiTableCell = {
  text: string;
  start: number;
  end: number;
};

export type AsciiTable = {
  headers: AsciiTableCell[];
  rows: AsciiTableCell[][];
};

export type PassageBlock =
  | { kind: "prose"; text: string; start: number }
  | { kind: "table"; text: string; start: number; table: AsciiTable };

const RULE_LINE = /^\s*-{3,}(?:\s+-{3,})+\s*$/;

function dashRanges(rule: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const re = /-{3,}/g;
  let match = re.exec(rule);
  while (match) {
    ranges.push({ start: match.index, end: match.index + match[0].length });
    match = re.exec(rule);
  }
  return ranges;
}

function cellFromLine(
  line: string,
  lineStart: number,
  range: { start: number; end: number },
  nextStart: number | null,
): AsciiTableCell {
  const sliceEnd = nextStart == null ? line.length : Math.min(line.length, nextStart);
  const raw = line.slice(range.start, sliceEnd);
  const leading = raw.match(/^\s*/)?.[0].length ?? 0;
  const text = raw.trim();
  const start = lineStart + range.start + leading;
  return { text, start, end: start + text.length };
}

function parseRow(
  line: string,
  lineStart: number,
  ranges: Array<{ start: number; end: number }>,
): AsciiTableCell[] {
  return ranges.map((range, index) =>
    cellFromLine(line, lineStart, range, ranges[index + 1]?.start ?? null),
  );
}

/** Parse a fixed-width ASCII table that uses a dashed rule under the header. */
export function parseAsciiTableBlock(block: string): AsciiTable | null {
  const lines = block.split("\n");
  const ruleIndex = lines.findIndex((line) => RULE_LINE.test(line));
  if (ruleIndex <= 0) return null;

  const ranges = dashRanges(lines[ruleIndex]);
  if (ranges.length < 2) return null;

  let headerIndex = ruleIndex - 1;
  while (headerIndex >= 0 && lines[headerIndex].trim() === "") headerIndex -= 1;
  if (headerIndex < 0) return null;

  let lineStart = 0;
  const starts = lines.map((line) => {
    const start = lineStart;
    lineStart += line.length + 1;
    return start;
  });

  const headers = parseRow(lines[headerIndex], starts[headerIndex], ranges);
  if (headers.some((cell) => !cell.text)) return null;

  const rows: AsciiTableCell[][] = [];
  for (let i = ruleIndex + 1; i < lines.length; i += 1) {
    if (lines[i].trim() === "") {
      if (rows.length > 0) break;
      continue;
    }
    const row = parseRow(lines[i], starts[i], ranges);
    if (row.every((cell) => !cell.text)) break;
    rows.push(row);
  }

  if (rows.length === 0) return null;
  return { headers, rows };
}

export function splitPassageBlocks(text: string): PassageBlock[] {
  const blocks: PassageBlock[] = [];
  const parts = text.split(/(\n{2,})/);
  let offset = 0;

  for (const part of parts) {
    if (!part) continue;
    if (/^\n{2,}$/.test(part)) {
      offset += part.length;
      continue;
    }
    const table = parseAsciiTableBlock(part);
    if (table) {
      blocks.push({ kind: "table", text: part, start: offset, table });
    } else {
      blocks.push({ kind: "prose", text: part, start: offset });
    }
    offset += part.length;
  }

  return blocks;
}
