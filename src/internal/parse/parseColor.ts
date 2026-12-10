/**
 * Parses a CSS Color 4 color string into a plain record: hex colors, named
 * colors and `transparent`, and the `rgb[a]()`, `hsl[a]()`, `hwb()`, `lab()`,
 * `lch()`, `oklab()`, `oklch()` and `color()` functions.
 *
 * Spec: CSS Color 4, W3C CRD of 7 December 2026,
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/ (sections cited as §).
 *
 * Deliberate differences from a CSS parser (plan Approach, "Parsing"):
 * - Comments, escapes, `calc()`, `currentcolor`, system colors and CSS
 *   Color 5 syntax are not supported; such strings are invalid.
 * - The closing `)` is required (CSS would close it at end of input), and
 *   two values must be separated (see `tokenize`).
 * - Hues are stored as written, in degrees, not normalised to [0, 360).
 * - Values are stored on our channel scales (src/spaces/), and only the
 *   spec's parse-time clamps are applied, here and nowhere else.
 * - A value that is finite as written but not once scaled (`1e306turn`)
 *   makes the string invalid, since a record cannot hold Infinity.
 */

import type { Channel } from "../../spaces/ColorSpace.js";
import { type ColorSpaceId, colorSpaces } from "../../spaces/index.js";
import type { ColorRecord } from "../ColorRecord.js";
import { namedColors } from "../namedColors.js";
import { type AngleUnit, type Token, tokenize } from "./tokenize.js";

type ValueToken = Exclude<Token, { kind: "slash" | "comma" }>;

/**
 * Reads one channel token into its stored value: `null` for `none`,
 * `undefined` when the token is not allowed in that position.
 */
type ChannelReader = (token: ValueToken) => Channel | undefined;

/** Which token kinds a function's legacy (comma) syntax accepts. */
type LegacyCheck = (channels: readonly ValueToken[]) => boolean;

interface FunctionSyntax {
  readonly space: ColorSpaceId;
  readonly channels: readonly [ChannelReader, ChannelReader, ChannelReader];
  /** Present only for the functions that have a legacy syntax (§4.1.2). */
  readonly legacy?: LegacyCheck;
}

/** `name(arguments)`; the name must touch the parenthesis (function-token). */
const FUNCTION = /^([A-Za-z-]+)\(([\s\S]*)\)$/;
/** §5.2: 3, 4, 6 or 8 hex digits after `#`. */
const HEX = /^#([0-9A-Fa-f]{3,4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
/** ASCII letters only, so look-alikes such as U+212A KELVIN SIGN fail. */
const NAMED_COLOR = /^[A-Za-z]+$/;
/** The color space ident of `color()`, which whitespace must follow. */
const COLOR_SPACE_IDENT = /^[ \t\n\r\f]*([A-Za-z0-9_-]+)(?=[ \t\n\r\f])/;

const HEX_RADIX = 16;
/** `#rgb` and `#rgba` use one digit per channel. */
const SHORT_HEX_MAX_DIGITS = 4;
const BYTE_MAX = 255;
const PERCENT = 100;
const DEGREES_PER_TURN = 360;
const DEGREES_PER_HALF_TURN = 180;
const GRADIANS_PER_TURN = 400;

/** §4.3: `<hue>` angle units, as degrees. */
const TO_DEGREES: Readonly<Record<AngleUnit, (value: number) => number>> = {
  deg: (value) => value,
  grad: (value) => (value * DEGREES_PER_TURN) / GRADIANS_PER_TURN,
  rad: (value) => (value * DEGREES_PER_HALF_TURN) / Math.PI,
  turn: (value) => value * DEGREES_PER_TURN,
};

/**
 * §6.1 keyword -> `rrggbb`. A Map of own entries, so inherited names such as
 * `constructor` or `toString` are not colors. (`Object.hasOwn` is ES2022,
 * past our lib.)
 */
const NAMED_COLORS: ReadonlyMap<string, string> = new Map(
  Object.entries(namedColors),
);

/** `color()` idents (§10.1 `<predefined-rgb>`, `<xyz-space>`). */
const COLOR_FUNCTION_SPACES: ReadonlyMap<string, ColorSpaceId> = new Map<
  string,
  ColorSpaceId
>([
  ["srgb", "srgb"],
  ["srgb-linear", "srgb-linear"],
  ["display-p3", "display-p3"],
  ["display-p3-linear", "display-p3-linear"],
  ["a98-rgb", "a98-rgb"],
  ["prophoto-rgb", "prophoto-rgb"],
  ["rec2020", "rec2020"],
  // §10.9: "the reference white for xyz-d65 and xyz is D65": the same space.
  ["xyz", "xyz-d65"],
  ["xyz-d50", "xyz-d50"],
  ["xyz-d65", "xyz-d65"],
]);

/** CSS whitespace (CSS Syntax 3 §4.2), unlike String#trim's Unicode set. */
function isCssWhitespace(char: string | undefined): boolean {
  return (
    char === " " ||
    char === "\t" ||
    char === "\n" ||
    char === "\r" ||
    char === "\f"
  );
}

/**
 * Strips CSS whitespace from both ends in one linear scan. A regex such as
 * `/^ws+|ws+$/g` retries the trailing alternative at every interior
 * whitespace run, which is quadratic on untrusted input.
 */
function trimCssWhitespace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isCssWhitespace(text[start])) start += 1;
  while (end > start && isCssWhitespace(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type ChannelIndex = 0 | 1 | 2;

/**
 * A reference maximum of 100 means the percentage's number is the stored
 * value. Scaling it ((v / 100) * 100) is not an identity in floating point
 * and would break the serialiser's textual fixed point at high precision.
 */
const IDENTITY_REFERENCE = 100;

/** Upper end of a channel's CSS reference range: the value of 100%. */
function percentReference(space: ColorSpaceId, index: ChannelIndex): number {
  return colorSpaces[space].ranges[index][1];
}

interface ScalarOptions {
  /** Clamp the stored value to this minimum (spec parse-time clamp). */
  readonly min?: number;
  /** Clamp the stored value to this maximum (spec parse-time clamp). */
  readonly max?: number;
}

/**
 * A `<number> | <percentage> | none` channel whose numbers are already on
 * the stored scale and whose 100% is the space's reference-range maximum.
 */
function scalar(
  space: ColorSpaceId,
  index: ChannelIndex,
  { min = -Infinity, max = Infinity }: ScalarOptions = {},
): ChannelReader {
  const reference = percentReference(space, index);
  return (token) => {
    if (token.kind === "none") return null;
    if (token.kind === "number") return clamp(token.value, min, max);
    if (token.kind === "percentage") {
      if (reference === IDENTITY_REFERENCE) return clamp(token.value, min, max);
      return clamp((token.value / PERCENT) * reference, min, max);
    }
    return undefined;
  };
}

/**
 * §5.1: r, g and b are numbers on 0-255 or percentages (100% = 255), clamped
 * to [0, 255] at parsed-value time. Stored on srgb's 0-1 scale.
 */
const readRgb: ChannelReader = (token) => {
  if (token.kind === "none") return null;
  if (token.kind === "number") return clamp(token.value / BYTE_MAX, 0, 1);
  if (token.kind === "percentage") return clamp(token.value / PERCENT, 0, 1);
  return undefined;
};

/**
 * §4.3: `<hue> = <number> | <angle>`, a number being degrees. Stored in
 * degrees as written: the spec's normalisation to [0, 360) is left to hue
 * math (plan Approach, "Numeric edge cases").
 */
const readHue: ChannelReader = (token) => {
  if (token.kind === "none") return null;
  if (token.kind === "number") return token.value;
  if (token.kind === "angle") return TO_DEGREES[token.unit](token.value);
  return undefined;
};

/**
 * §4.2: `<alpha-value> = <number> | <percentage>` (100% = 1), clamped to
 * [0, 1] at parsed-value time; modern syntax adds `none`.
 */
const readAlpha: ChannelReader = (token) => {
  if (token.kind === "none") return null;
  if (token.kind === "number") return clamp(token.value, 0, 1);
  if (token.kind === "percentage") return clamp(token.value / PERCENT, 0, 1);
  return undefined;
};

/** §5.1 legacy rgb: `<percentage>#{3}` or `<number>#{3}`, never mixed. */
const isLegacyRgb: LegacyCheck = (channels) =>
  channels.every((token) => token.kind === "number") ||
  channels.every((token) => token.kind === "percentage");

/** §7 legacy hsl: `<hue>, <percentage>, <percentage>`. */
const isLegacyHsl: LegacyCheck = ([hue, saturation, lightness]) =>
  (hue?.kind === "number" || hue?.kind === "angle") &&
  saturation?.kind === "percentage" &&
  lightness?.kind === "percentage";

const RGB: FunctionSyntax = {
  space: "srgb",
  channels: [readRgb, readRgb, readRgb],
  legacy: isLegacyRgb,
};

const HSL: FunctionSyntax = {
  space: "hsl",
  channels: [
    readHue,
    // §7: "if the saturation is less than 0% it is clamped to 0% at
    // parsed-value time". Lightness has no parse-time clamp.
    scalar("hsl", 1, { min: 0 }),
    scalar("hsl", 2),
  ],
  legacy: isLegacyHsl,
};

// §8: out-of-range whiteness and blackness "are not invalid" and no
// parse-time clamp is defined; W + B >= 100% is handled by conversion.
const HWB: FunctionSyntax = {
  space: "hwb",
  channels: [readHue, scalar("hwb", 1), scalar("hwb", 2)],
};

/** §9.3 lab/lch and §9.4 oklab/oklch: L clamped to its reference range. */
function lightness(space: "lab" | "lch" | "oklab" | "oklch"): ChannelReader {
  return scalar(space, 0, { min: 0, max: percentReference(space, 0) });
}

const LAB: FunctionSyntax = {
  space: "lab",
  channels: [lightness("lab"), scalar("lab", 1), scalar("lab", 2)],
};

const OKLAB: FunctionSyntax = {
  space: "oklab",
  channels: [lightness("oklab"), scalar("oklab", 1), scalar("oklab", 2)],
};

// §9.3 / §9.4: a negative chroma "is clamped to 0 at parsed-value time".
const LCH: FunctionSyntax = {
  space: "lch",
  channels: [lightness("lch"), scalar("lch", 1, { min: 0 }), readHue],
};

const OKLCH: FunctionSyntax = {
  space: "oklch",
  channels: [lightness("oklch"), scalar("oklch", 1, { min: 0 }), readHue],
};

/** Functions other than `color()`, keyed by lowercase name. */
const FUNCTIONS: ReadonlyMap<string, FunctionSyntax> = new Map([
  // §5.1, §7: rgba() and hsla() are aliases with identical grammars.
  ["rgb", RGB],
  ["rgba", RGB],
  ["hsl", HSL],
  ["hsla", HSL],
  ["hwb", HWB],
  ["lab", LAB],
  ["lch", LCH],
  ["oklab", OKLAB],
  ["oklch", OKLCH],
]);

/** §10.1: every `color()` channel is `<number> | <percentage> | none`. */
function colorFunctionSyntax(space: ColorSpaceId): FunctionSyntax {
  // §10.1: out-of-gamut values "are not invalid, and are retained"; no
  // clamp. 100% = 1.0 for every predefined space (§10.2 to §10.9).
  return {
    space,
    channels: [scalar(space, 0), scalar(space, 1), scalar(space, 2)],
  };
}

const COLOR_FUNCTIONS: ReadonlyMap<string, FunctionSyntax> = new Map(
  [...COLOR_FUNCTION_SPACES].map(([ident, space]) => [
    ident,
    colorFunctionSyntax(space),
  ]),
);

function isValue(token: Token): token is ValueToken {
  return token.kind !== "slash" && token.kind !== "comma";
}

interface SplitArguments {
  readonly channels: readonly ValueToken[];
  readonly alpha: ValueToken | undefined;
}

const CHANNEL_COUNT = 3;
const MODERN_WITH_ALPHA = CHANNEL_COUNT + 2;
const LEGACY_WITHOUT_ALPHA = CHANNEL_COUNT * 2 - 1;
const LEGACY_WITH_ALPHA = LEGACY_WITHOUT_ALPHA + 2;

/** §4.1.1: `a b c` or `a b c / alpha`. */
function splitModern(tokens: readonly Token[]): SplitArguments | null {
  const channels = tokens.slice(0, CHANNEL_COUNT);
  if (channels.length !== CHANNEL_COUNT || !channels.every(isValue)) {
    return null;
  }
  if (tokens.length === CHANNEL_COUNT) return { channels, alpha: undefined };

  const [slash, alpha] = tokens.slice(CHANNEL_COUNT);
  if (tokens.length !== MODERN_WITH_ALPHA || slash?.kind !== "slash") {
    return null;
  }
  if (alpha === undefined || !isValue(alpha)) return null;
  return { channels, alpha };
}

/** §4.1.2: `a, b, c` or `a, b, c, alpha`; `none` is not allowed. */
function splitLegacy(tokens: readonly Token[]): SplitArguments | null {
  if (
    tokens.length !== LEGACY_WITHOUT_ALPHA &&
    tokens.length !== LEGACY_WITH_ALPHA
  ) {
    return null;
  }
  const values: ValueToken[] = [];
  for (const [i, token] of tokens.entries()) {
    const isCommaPosition = i % 2 === 1;
    if (isCommaPosition) {
      if (token.kind !== "comma") return null;
      continue;
    }
    if (!isValue(token) || token.kind === "none") return null;
    values.push(token);
  }
  return {
    channels: values.slice(0, CHANNEL_COUNT),
    alpha: values[CHANNEL_COUNT],
  };
}

/** Reads every channel and the alpha; null when any one is invalid. */
function readArguments(
  syntax: FunctionSyntax,
  { channels, alpha }: SplitArguments,
): ColorRecord | null {
  const coords: Channel[] = [];
  for (const [i, read] of syntax.channels.entries()) {
    const token = channels[i];
    if (token === undefined) return null;
    const channel = read(token);
    if (channel === undefined) return null;
    if (channel !== null && !Number.isFinite(channel)) return null;
    coords.push(channel);
  }
  const alphaValue = alpha === undefined ? 1 : readAlpha(alpha);
  if (alphaValue === undefined) return null;
  const [first, second, third] = coords as [Channel, Channel, Channel];
  return {
    space: syntax.space,
    coords: [first, second, third],
    alpha: alphaValue,
  };
}

function parseArguments(
  syntax: FunctionSyntax,
  argumentText: string,
): ColorRecord | null {
  const tokens = tokenize(argumentText);
  if (tokens === null) return null;

  const isLegacy = tokens.some((token) => token.kind === "comma");
  if (!isLegacy) {
    const split = splitModern(tokens);
    return split === null ? null : readArguments(syntax, split);
  }

  // §4.1.2: legacy syntax exists only where the web needs it (rgb, hsl).
  if (syntax.legacy === undefined) return null;
  const split = splitLegacy(tokens);
  if (split === null || !syntax.legacy(split.channels)) return null;
  return readArguments(syntax, split);
}

/** §10.1: `color(<ident> c1 c2 c3 [/ alpha])`. */
function parseColorFunction(argumentText: string): ColorRecord | null {
  const ident = COLOR_SPACE_IDENT.exec(argumentText);
  if (ident === null) return null;
  const [identText, name = ""] = ident;
  const syntax = COLOR_FUNCTIONS.get(name.toLowerCase());
  if (syntax === undefined) return null;
  return parseArguments(syntax, argumentText.slice(identText.length));
}

/** Two hex digits (or one, doubled) as a 0-1 channel. */
function hexChannel(digits: string): number {
  const pair = digits.length === 1 ? digits + digits : digits;
  return Number.parseInt(pair, HEX_RADIX) / BYTE_MAX;
}

/** §5.2: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`; `digits` already valid. */
function parseHexDigits(digits: string): ColorRecord {
  const width = digits.length <= SHORT_HEX_MAX_DIGITS ? 1 : 2;
  const channels: number[] = [];
  for (let i = 0; i < digits.length; i += width) {
    channels.push(hexChannel(digits.slice(i, i + width)));
  }
  const [red = 0, green = 0, blue = 0, alpha = 1] = channels;
  return { space: "srgb", coords: [red, green, blue], alpha };
}

/** §6.1 named colors and §6.3 `transparent`, ASCII case-insensitive. */
function parseNamedColor(name: string): ColorRecord | null {
  if (!NAMED_COLOR.test(name)) return null;
  const keyword = name.toLowerCase();
  // §6.3: transparent black.
  if (keyword === "transparent") {
    return { space: "srgb", coords: [0, 0, 0], alpha: 0 };
  }
  const hex = NAMED_COLORS.get(keyword);
  return hex === undefined ? null : parseHexDigits(hex);
}

/**
 * Parses a CSS color string into `{ space, coords, alpha }`, or returns
 * `null` when the string is not a valid color in the supported syntax.
 * Never throws for a string. `none` is `null`; see the module comment for
 * scales and clamps.
 */
export function parseColor(input: string): ColorRecord | null {
  const text = trimCssWhitespace(input);

  const hex = HEX.exec(text);
  if (hex !== null) return parseHexDigits(hex[1] ?? "");

  const call = FUNCTION.exec(text);
  if (call === null) return parseNamedColor(text);

  const [, name = "", argumentText = ""] = call;
  // `name` is ASCII by the FUNCTION pattern, so this is ASCII lowercasing.
  const functionName = name.toLowerCase();
  if (functionName === "color") return parseColorFunction(argumentText);
  const syntax = FUNCTIONS.get(functionName);
  if (syntax === undefined) return null;
  return parseArguments(syntax, argumentText);
}
