import type { ReactNode } from "react";

/** Mixed number, then a simple a/b. Digits only, so and/or and URLs stay plain. */
const MIXED_FRACTION_RE =
  /(^|[^A-Za-z0-9./])(-|−)?(\d+)\s+(\d+)\s*\/\s*(\d+)(?![A-Za-z0-9/])/g;
const SIMPLE_FRACTION_RE =
  /(^|[^A-Za-z0-9./])(-|−)?(\d+)\s*\/\s*(\d+)(?![A-Za-z0-9/])/g;
/**
 * Algebra fraction such as (y + 5)/3, 90/(y + 1), 3x/4 or a/b. One side must hold a letter
 * or parentheses (plain number fractions are left to the rules above). Terms are a number
 * with at most one lowercase letter, so words like and/or, his/her and URLs stay plain.
 */
const ALGEBRA_OPERAND = String.raw`(?:\([^()/\n]+\)|\d+(?:\.\d+)?[a-z]?[²³]?|[a-z][²³]?)`;
const ALGEBRA_FRACTION_RE = new RegExp(
  String.raw`(^|[^A-Za-z0-9./)])(-|−)?(${ALGEBRA_OPERAND})\s*\/\s*(${ALGEBRA_OPERAND})(?![A-Za-z0-9/(])`,
  "g",
);
const UNIT_BEFORE_RE = /\d\s$/;

function isPlainNumber(operand: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(operand);
}

function unwrap(operand: string): string {
  return operand.startsWith("(") && operand.endsWith(")") ? operand.slice(1, -1).trim() : operand;
}

/** *feel* / *understood*. Skips 3*4 and unmatched stars. */
const EMPHASIS_RE = /\*([A-Za-z](?:[^*]*[A-Za-z])?)\*/g;

function StackedFraction({
  sign,
  whole,
  numerator,
  denominator,
}: {
  sign?: string;
  whole?: string;
  numerator: string;
  denominator: string;
}) {
  const spoken = whole
    ? `${sign ?? ""}${whole} ${numerator}/${denominator}`
    : `${sign ?? ""}${numerator}/${denominator}`;

  return (
    <span className="math-mixed" title={spoken}>
      {sign ? <span className="math-sign">{sign}</span> : null}
      {whole ? <span className="math-whole">{whole}</span> : null}
      <span className="math-frac" aria-label={spoken}>
        <span className="math-num">{numerator}</span>
        <span className="math-bar" aria-hidden />
        <span className="math-den">{denominator}</span>
      </span>
    </span>
  );
}

function replaceFractions(
  text: string,
  pattern: RegExp,
  toNode: (match: RegExpExecArray) => ReactNode,
): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  pattern.lastIndex = 0;
  let match = pattern.exec(text);
  let index = 0;
  while (match) {
    const start = match.index;
    if (start > last) nodes.push(text.slice(last, start));
    nodes.push(<span key={`${pattern.source}-${index}`}>{toNode(match)}</span>);
    last = start + match[0].length;
    index += 1;
    match = pattern.exec(text);
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderSimpleFractions(text: string, keyPrefix: string): ReactNode[] {
  return replaceFractions(text, SIMPLE_FRACTION_RE, (match) => (
    <>
      {match[1]}
      <StackedFraction sign={match[2]} numerator={match[3]} denominator={match[4]} />
    </>
  )).map((node, i) => <span key={`${keyPrefix}-s-${i}`}>{node}</span>);
}

function renderAlgebraFractions(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let pending = "";
  let last = 0;
  let index = 0;
  ALGEBRA_FRACTION_RE.lastIndex = 0;
  let match = ALGEBRA_FRACTION_RE.exec(text);
  while (match) {
    const [whole, lead, sign, numerator, denominator] = match;
    const bothBareLetters = /^[a-z]$/.test(numerator) && /^[a-z]$/.test(denominator);
    const isUnit = bothBareLetters && UNIT_BEFORE_RE.test(text.slice(0, match.index + lead.length));
    const skip = (isPlainNumber(numerator) && isPlainNumber(denominator)) || isUnit;
    if (!skip) {
      pending += text.slice(last, match.index) + lead;
      if (pending) nodes.push(renderNumericFractions(pending, `${keyPrefix}-a-${index}`));
      pending = "";
      nodes.push(
        <span key={`${keyPrefix}-af-${index}`}>
          <StackedFraction sign={sign} numerator={unwrap(numerator)} denominator={unwrap(denominator)} />
        </span>,
      );
      last = match.index + whole.length;
      index += 1;
    }
    match = ALGEBRA_FRACTION_RE.exec(text);
  }
  const rest = text.slice(last);
  if (rest) nodes.push(renderNumericFractions(rest, `${keyPrefix}-a-${index}`));
  return nodes;
}

function renderFractions(text: string, keyPrefix: string): ReactNode {
  if (!text.includes("/")) return text;
  return <>{renderAlgebraFractions(text, keyPrefix)}</>;
}

function renderNumericFractions(text: string, keyPrefix: string): ReactNode {
  if (!text.includes("/")) return <span key={keyPrefix}>{text}</span>;

  const mixed = replaceFractions(text, MIXED_FRACTION_RE, (match) => (
    <>
      {match[1]}
      <StackedFraction
        sign={match[2]}
        whole={match[3]}
        numerator={match[4]}
        denominator={match[5]}
      />
    </>
  ));

  return (
    <span key={keyPrefix}>
      {mixed.map((part, i) =>
        typeof part === "string" ? (
          <span key={`${keyPrefix}-m-${i}`}>{renderSimpleFractions(part, `${keyPrefix}-m-${i}`)}</span>
        ) : (
          <span key={`${keyPrefix}-m-${i}`}>{part}</span>
        ),
      )}
    </span>
  );
}

function Marker({ keep }: { keep: boolean }) {
  if (!keep) return null;
  return (
    <span aria-hidden className="hidden">
      *
    </span>
  );
}

function splitEmphasis(text: string, keepMarkers: boolean, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  EMPHASIS_RE.lastIndex = 0;
  let match = EMPHASIS_RE.exec(text);
  let index = 0;
  while (match) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    nodes.push(
      <em key={`${keyPrefix}-em-${index}`} className="italic">
        <Marker keep={keepMarkers} />
        {match[1]}
        <Marker keep={keepMarkers} />
      </em>,
    );
    last = match.index + match[0].length;
    index += 1;
    match = EMPHASIS_RE.exec(text);
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export function renderMathText(text: string, keepEmphasisMarkers = false): ReactNode {
  if (!text) return text;
  const hasSlash = text.includes("/");
  const hasStar = text.includes("*");
  if (!hasSlash && !hasStar) return text;

  const parts = hasStar ? splitEmphasis(text, keepEmphasisMarkers, "e") : [text];
  return parts.map((part, i) => {
    if (typeof part !== "string") return <span key={`e-${i}`}>{part}</span>;
    if (!hasSlash) return <span key={`e-${i}`}>{part}</span>;
    return <span key={`e-${i}`}>{renderFractions(part, `e-${i}`)}</span>;
  });
}

export function MathText({
  text,
  keepEmphasisMarkers = false,
}: {
  text: string;
  keepEmphasisMarkers?: boolean;
}) {
  return <>{renderMathText(text, keepEmphasisMarkers)}</>;
}
