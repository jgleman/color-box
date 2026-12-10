/**
 * Tokenizer for the argument list of a CSS color function, i.e. the text
 * between the parentheses of `rgb(...)`, `oklch(...)`, `color(...)` and so on.
 * Function names, parentheses, hex and named colors are the parser's job.
 *
 * Numbers follow CSS Syntax 3 section 4.3.12 ("consume a number"). Anything
 * the color grammar has no use for (other identifiers, strings, `*`, comments,
 * escapes, other units) makes the whole input invalid, and so does a value
 * that runs straight into another value.
 */

export type AngleUnit = "deg" | "rad" | "grad" | "turn";

interface TokenPosition {
  /** Index of the first character, in the string passed to `tokenize`. */
  readonly start: number;
  /** Index one past the last character. */
  readonly end: number;
  /** Whether CSS whitespace sits between this token and the previous one. */
  readonly hasSpaceBefore: boolean;
}

export type NumberToken = TokenPosition & {
  readonly kind: "number";
  readonly value: number;
};

export type PercentageToken = TokenPosition & {
  readonly kind: "percentage";
  readonly value: number;
};

/** A number with an angle unit. `unit` is always lowercase. */
export type AngleToken = TokenPosition & {
  readonly kind: "angle";
  readonly value: number;
  readonly unit: AngleUnit;
};

export type NoneToken = TokenPosition & { readonly kind: "none" };
export type SlashToken = TokenPosition & { readonly kind: "slash" };
export type CommaToken = TokenPosition & { readonly kind: "comma" };

export type Token =
  | NumberToken
  | PercentageToken
  | AngleToken
  | NoneToken
  | SlashToken
  | CommaToken;

/** CSS Syntax 3 section 4.2: space, tab, line feed, carriage return, form feed. */
const WHITESPACE = /[ \t\n\r\f]+/y;

// Sticky regexes: each one matches at `lastIndex` only. A dot must be followed
// by a digit (`1.` is not a number) and an `e` only starts an exponent when
// digits follow it, as in the CSS spec.
const NUMBER = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const UNIT = /[A-Za-z][A-Za-z0-9_-]*/y;
const KEYWORD = /[A-Za-z][A-Za-z0-9_-]*/y;

const ANGLE_UNITS: ReadonlySet<string> = new Set([
  "deg",
  "rad",
  "grad",
  "turn",
]);

function isAngleUnit(unit: string): unit is AngleUnit {
  return ANGLE_UNITS.has(unit);
}

/** Matches `pattern` (sticky) at `index`; returns the matched text or null. */
function matchAt(pattern: RegExp, input: string, index: number): string | null {
  pattern.lastIndex = index;
  const match = pattern.exec(input);
  return match === null ? null : match[0];
}

/** Whether the token is a value (as opposed to a slash or comma). */
function isValue(token: Token): boolean {
  return token.kind !== "slash" && token.kind !== "comma";
}

/**
 * Reads the number at `index` and whatever unit follows it. Returns null when
 * the number is not finite or the unit is not `%` or an angle unit.
 */
function readNumeric(
  input: string,
  index: number,
  hasSpaceBefore: boolean,
): NumberToken | PercentageToken | AngleToken | null {
  const text = matchAt(NUMBER, input, index);
  if (text === null) return null;
  const value = Number(text);
  // `1e400` is a valid CSS number but overflows; Infinity must not leak out.
  if (!Number.isFinite(value)) return null;
  const numberEnd = index + text.length;

  if (input[numberEnd] === "%") {
    const end = numberEnd + 1;
    return { kind: "percentage", value, start: index, end, hasSpaceBefore };
  }

  const unitText = matchAt(UNIT, input, numberEnd);
  if (unitText === null) {
    return {
      kind: "number",
      value,
      start: index,
      end: numberEnd,
      hasSpaceBefore,
    };
  }
  const unit = unitText.toLowerCase();
  if (!isAngleUnit(unit)) return null;
  const end = numberEnd + unitText.length;
  return { kind: "angle", value, unit, start: index, end, hasSpaceBefore };
}

/**
 * Splits the argument list of a color function into tokens, or returns null
 * when the input is not valid. Leading and trailing whitespace is ignored;
 * blank input gives an empty array.
 *
 * Two values (number, percentage, angle, `none`) must be separated by
 * whitespace, a slash or a comma. `1.2.3` (`1.2` then `.3`), `1-2` and `10%20`
 * are therefore invalid. `1/2` and `1,2` are fine.
 */
export function tokenize(input: string): Token[] | null {
  const tokens: Token[] = [];
  let index = 0;
  let hasSpaceBefore = false;

  while (index < input.length) {
    const space = matchAt(WHITESPACE, input, index);
    if (space !== null) {
      index += space.length;
      hasSpaceBefore = true;
      continue;
    }

    const token = readToken(input, index, hasSpaceBefore);
    if (token === null) return null;

    const previous = tokens[tokens.length - 1];
    const isGlued = previous !== undefined && !hasSpaceBefore;
    if (isGlued && isValue(previous) && isValue(token)) return null;

    tokens.push(token);
    index = token.end;
    hasSpaceBefore = false;
  }

  return tokens;
}

function readToken(
  input: string,
  index: number,
  hasSpaceBefore: boolean,
): Token | null {
  const char = input[index];
  const end = index + 1;
  if (char === "/") return { kind: "slash", start: index, end, hasSpaceBefore };
  if (char === ",") return { kind: "comma", start: index, end, hasSpaceBefore };

  const keyword = matchAt(KEYWORD, input, index);
  if (keyword !== null) {
    if (keyword.toLowerCase() !== "none") return null;
    const keywordEnd = index + keyword.length;
    return { kind: "none", start: index, end: keywordEnd, hasSpaceBefore };
  }

  return readNumeric(input, index, hasSpaceBefore);
}
