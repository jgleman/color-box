import type {
  Channel,
  ChannelRange,
  ChannelTuple,
} from "../spaces/ColorSpace.js";
import { type ColorSpaceId, getColorSpace } from "../spaces/index.js";
import type { ColorRecord } from "./ColorRecord.js";
import { convert, noneAsZero } from "./convert.js";
import { toGamut } from "./gamut.js";

/*
 * Color serialisation: our own modern syntax (plan Approach,
 * "Serialisation"), not the browser's computed-value form. Spec: CSS Color
 * 4, W3C CRD of 7 December 2026,
 * https://www.w3.org/TR/2026/CRD-css-color-4-20261207/ (sections cited as §).
 *
 * Guarantees, checked by serialize.test.ts and serializeSweep.test.ts:
 * - Textual: serialize(parseColor(serialize(c))) === serialize(c) at the
 *   default precision. At very high precisions (about 14-16 decimals) srgb
 *   `rgb()` output can drift in the last digit through the parser's
 *   `/ 255` step, so it is not guaranteed there.
 * - Numerical: with `precision: Infinity`, the string parses back to the
 *   same color within 1e-9 per channel (compared in xyz-d65).
 * - Representation (space, `none` channels) is kept unless the srgb
 *   fallback (hsl/hwb outside srgb) or the xyz fallback below applies.
 *
 * Every rule looks at the values as they will be printed (rounded), since
 * that is what the parser will see.
 */

export interface SerializeOptions {
  /** Convert to this space first; defaults to the record's own space. */
  readonly space?: ColorSpaceId;
  /**
   * Maximum decimal places per number (trailing zeros are stripped): an
   * integer from 0 to 100, or `Infinity` for no intentional rounding
   * (shortest round-trip formatting, which may use exponent notation).
   */
  readonly precision?: number;
}

/** Plan Open question 2: max 5 decimal places. */
export const DEFAULT_PRECISION = 5;
/** `Number#toFixed` accepts 0 to 100 fraction digits. */
const MAX_PRECISION = 100;
/**
 * `Number#toFixed` switches to exponent notation from 1e21 (ECMA-262
 * Number.prototype.toFixed step 10).
 */
const TO_FIXED_LIMIT = 1e21;
const BYTE_MAX = 255;
const HEX_RADIX = 16;
const FALLBACK_SPACE = "xyz-d65";
/**
 * How close to a parse-time clamp bound a value must be to be treated as
 * on it, as a fraction of the channel's reference-range maximum (so 1e-10
 * for lab L, 1e-12 for oklab L).
 *
 * Conversions leave noise of a few ulps on values that are exactly on a
 * bound: srgb white is oklch L 1.0000000000000002. At finite precision
 * rounding absorbs it, but with `precision: Infinity` it would send white
 * to the `color(xyz-d65 …)` fallback. Such a value is written as the bound
 * itself: a change ~1000x below the 1e-9 numerical guarantee, and far
 * above conversion noise (~1e-15 relative).
 */
const CLAMP_NOISE = 1e-12;

/** CSS function name and per-channel unit of the spaces that have one. */
interface FunctionSyntax {
  readonly name: string;
  readonly units: readonly [string, string, string];
}

const NUMBERS = ["", "", ""] as const;
/**
 * hsl and hwb write their 0-100 channels as percentages: the form every
 * browser has accepted since CSS Color 3 (the plain-number form is a later
 * Color 4 addition) and the one used by the spec's own examples. Stored and
 * printed values are on the same 0-100 scale, so the printed number is the
 * stored value and the parser reads it back unscaled.
 */
const HUE_PERCENT_PERCENT = ["", "%", "%"] as const;

/**
 * Spaces with their own function. lab/lch/oklab/oklch use plain numbers:
 * percentages would be scaled on parse (100% = 0.4 for oklch C), adding
 * float noise. srgb is handled separately (rgb() or color(srgb …)); every
 * other space is written with color().
 */
const FUNCTIONS: Partial<Record<ColorSpaceId, FunctionSyntax>> = {
  hsl: { name: "hsl", units: HUE_PERCENT_PERCENT },
  hwb: { name: "hwb", units: HUE_PERCENT_PERCENT },
  lab: { name: "lab", units: NUMBERS },
  lch: { name: "lch", units: NUMBERS },
  oklab: { name: "oklab", units: NUMBERS },
  oklch: { name: "oklch", units: NUMBERS },
};

/** Functions that browsers read as sRGB, clamping values outside it. */
const BROWSER_SRGB_ONLY: ReadonlySet<ColorSpaceId> = new Set(["hsl", "hwb"]);

const UNCLAMPED: ChannelRange = [-Infinity, Infinity];
const NON_NEGATIVE: ChannelRange = [0, Infinity];

/** L clamped to its reference range (lab 0-100, oklab 0-1). */
function lightnessRange(space: ColorSpaceId): ChannelRange {
  return getColorSpace(space).ranges[0];
}

/**
 * The parse-time clamps of the functions above, mirroring
 * src/internal/parse/parseColor.ts exactly (§7 hsl saturation, §9.3 lab/lch,
 * §9.4 oklab/oklch). hwb, lab/oklab a and b, hsl lightness and hues have
 * none. A value outside one of these would be changed by the parser, so a
 * color that has one is written as `color(xyz-d65 …)` instead.
 */
const PARSE_CLAMPS: Partial<
  Record<ColorSpaceId, readonly [ChannelRange, ChannelRange, ChannelRange]>
> = {
  hsl: [UNCLAMPED, NON_NEGATIVE, UNCLAMPED],
  lab: [lightnessRange("lab"), UNCLAMPED, UNCLAMPED],
  lch: [lightnessRange("lch"), NON_NEGATIVE, UNCLAMPED],
  oklab: [lightnessRange("oklab"), UNCLAMPED, UNCLAMPED],
  oklch: [lightnessRange("oklch"), NON_NEGATIVE, UNCLAMPED],
};

/** A finite non-negative integer up to 100, or Infinity. */
function checkPrecision(precision: number): number {
  if (typeof precision !== "number") {
    throw new TypeError(`precision must be a number, got ${typeof precision}`);
  }
  if (precision === Infinity) return precision;
  if (
    Number.isInteger(precision) &&
    precision >= 0 &&
    precision <= MAX_PRECISION
  ) {
    return precision;
  }
  throw new RangeError(
    `precision must be an integer from 0 to ${MAX_PRECISION}, or ` +
      `Infinity; got ${precision}`,
  );
}

/**
 * `1.5e+25` -> `15000000000000000000000000`. Only for |value| >= 1e21,
 * which is always an integer; the shortest round-trip digits padded with
 * zeros parse back to the same double.
 */
function expandExponent(value: number): string {
  const [mantissa = "", exponent = "0"] = String(value).split("e+");
  const sign = mantissa.startsWith("-") ? "-" : "";
  const digits = mantissa.replace("-", "").replace(".", "");
  return sign + digits.padEnd(Number(exponent) + 1, "0");
}

/**
 * Formats a number for CSS: at most `precision` decimals, trailing zeros
 * stripped, `-0` as `0`, no exponent unless `precision` is Infinity
 * (`String(value)`, whose exponent form the parser accepts).
 *
 * @throws RangeError when `value` is not finite
 */
function formatNumber(value: number, precision: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Cannot serialise a non-finite value: ${value}`);
  }
  // String(-0) is "0".
  if (precision === Infinity) return String(value);
  const text =
    Math.abs(value) >= TO_FIXED_LIMIT
      ? expandExponent(value)
      : value.toFixed(precision);
  const trimmed = text.includes(".") ? text.replace(/\.?0+$/, "") : text;
  return trimmed === "-0" ? "0" : trimmed;
}

function clamp(value: number, [min, max]: ChannelRange): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * A value within float noise of a clamp bound, moved onto it (see
 * CLAMP_NOISE); any other value unchanged.
 */
function snapToBound(value: number, range: ChannelRange, scale: number) {
  const noise = CLAMP_NOISE * scale;
  const [min, max] = range;
  if (value < min && value >= min - noise) return min;
  if (value > max && value <= max + noise) return max;
  return value;
}

function isWithin(value: number, [min, max]: ChannelRange): boolean {
  return value >= min && value <= max;
}

/** `/ a` for alpha below 1 or `none`; empty when it prints as 1. */
function formatAlpha(alpha: Channel, precision: number): string {
  if (alpha === null) return " / none";
  if (!(alpha >= 0 && alpha <= 1)) {
    throw new RangeError(`Alpha must be within [0, 1], got ${alpha}`);
  }
  const text = formatNumber(alpha, precision);
  return text === "1" ? "" : ` / ${text}`;
}

function formatChannels(channels: readonly (string | null)[]): string {
  return channels.map((channel) => channel ?? "none").join(" ");
}

/** `color(<id> c1 c2 c3[ / a])`, with no clamp on re-parse (§10.1). */
function formatColorFunction(
  space: ColorSpaceId,
  coords: ChannelTuple,
  alpha: string,
  precision: number,
): string {
  const channels = coords.map((c) =>
    c === null ? null : formatNumber(c, precision),
  );
  return `color(${space} ${formatChannels(channels)}${alpha})`;
}

/**
 * Whether every channel, rounded as `color(srgb …)` would print it, is
 * within [0, 1]. The single definition of "inside srgb" for choosing
 * between `rgb()` and `color(srgb …)`, and for deciding whether hsl and hwb
 * can be written in their own functions.
 */
function isPrintedInSrgb(coords: ChannelTuple, precision: number): boolean {
  return coords.every(
    (c) => c === null || isWithin(Number(formatNumber(c, precision)), [0, 1]),
  );
}

/**
 * srgb: `rgb(R G B)` on 0-255 when every channel, rounded as
 * `color(srgb …)` would print it, is within [0, 1]; else `color(srgb …)`.
 *
 * The choice uses the 0-1 rounding because that is the form the color is
 * otherwise printed in: deciding at the finer 0-255 scale would write
 * 1.000001 as `color(srgb 1 …)`, which re-parses as 1 and then prints as
 * rgb(), breaking the textual fixed point. Once rgb() is chosen, channels
 * are clamped to 0-255 before rounding, so a value that rounded into
 * [0, 1] cannot print as 255.00026 and be clamped by the parser (§5.1).
 */
function formatSrgb(
  coords: ChannelTuple,
  alpha: string,
  precision: number,
): string {
  if (!isPrintedInSrgb(coords, precision))
    return formatColorFunction("srgb", coords, alpha, precision);
  const bytes = coords.map((c) =>
    c === null
      ? null
      : formatNumber(clamp(c * BYTE_MAX, [0, BYTE_MAX]), precision),
  );
  return `rgb(${formatChannels(bytes)}${alpha})`;
}

/**
 * Writes a color record as a CSS color string (plan Approach,
 * "Serialisation"). Converts to `options.space` first when given.
 *
 * - srgb: `rgb(R G B)` (0-255) when every channel is within [0, 1] after
 *   rounding, else `color(srgb r g b)`.
 * - hsl / hwb: `hsl(H S% L%)`, `hwb(H W% B%)`.
 * - lab / lch / oklab / oklch: their functions, plain numbers.
 * - Every other space: `color(<id> c1 c2 c3)` (`xyz-d65`, never `xyz`).
 * - srgb fallback: browsers treat hsl() and hwb() as sRGB-only, so an hsl
 *   or hwb color whose srgb channels, rounded as printed, are outside [0, 1]
 *   is written as `color(srgb r g b)`; its space and `none` channels are
 *   lost. In-gamut hsl/hwb keep their function and `none`.
 * - xyz fallback: when a rounded value lies outside a range the parser
 *   clamps (lab/lch L 0-100, oklab/oklch L 0-1, lch/oklch C >= 0, hsl
 *   s >= 0), the color is written as `color(xyz-d65 x y z)` so that it
 *   re-parses to the same color; its space and `none` channels are lost.
 *   Values within float noise of a bound count as on it (CLAMP_NOISE).
 * - `none` is written literally, alpha as `/ a` and omitted when it prints
 *   as 1. Hues are written as stored (not normalised), `-0` as `0`.
 *
 * @throws RangeError when `precision` is not an integer from 0 to 100 or
 *   Infinity, when a channel is not finite, when alpha is outside [0, 1],
 *   or when a conversion is not finite
 * @throws TypeError when `precision` is not a number, or a space is not
 *   registered
 */
export function serialize(
  record: ColorRecord,
  options: SerializeOptions = {},
): string {
  const precision = checkPrecision(options.precision ?? DEFAULT_PRECISION);
  const color =
    options.space === undefined ? record : convert(record, options.space);
  const space = getColorSpace(color.space);
  const alpha = formatAlpha(color.alpha, precision);

  if (space.id === "srgb") return formatSrgb(color.coords, alpha, precision);
  const syntax = FUNCTIONS[space.id];
  if (syntax === undefined) {
    return formatColorFunction(space.id, color.coords, alpha, precision);
  }

  // Browsers treat hsl() and hwb() as sRGB-only and clamp anything outside,
  // so a color outside srgb is written as color(srgb …), their base space
  // (§7, §8). Conversion loses `none` channels, as in the xyz fallback.
  if (BROWSER_SRGB_ONLY.has(space.id)) {
    const srgb = convert(color, "srgb");
    if (!isPrintedInSrgb(srgb.coords, precision)) {
      return formatColorFunction("srgb", srgb.coords, alpha, precision);
    }
  }

  const clamps = PARSE_CLAMPS[space.id] ?? [UNCLAMPED, UNCLAMPED, UNCLAMPED];
  const channels: (string | null)[] = [];
  for (const [i, c] of color.coords.entries()) {
    if (c === null) {
      channels.push(null);
      continue;
    }
    const value = snapToBound(c, clamps[i], space.ranges[i][1]);
    const text = formatNumber(value, precision);
    if (!isWithin(Number(text), clamps[i])) {
      const xyz = convert(color, FALLBACK_SPACE);
      return formatColorFunction(FALLBACK_SPACE, xyz.coords, alpha, precision);
    }
    channels.push(text + syntax.units[i]);
  }
  return `${syntax.name}(${formatChannels(channels)}${alpha})`;
}

/**
 * `#rrggbb`, or `#rrggbbaa` when alpha is below 1, lowercase, after
 * mapping the color into srgb with `toGamut` (`none` channels as 0).
 * `none` alpha counts as 1. Alpha is quantised first: one that rounds to
 * the byte `ff` (e.g. 0.999) is written as opaque `#rrggbb`, the shortest
 * hex for that 8-bit color.
 *
 * @throws RangeError when alpha is outside [0, 1] or a conversion is not
 *   finite
 * @throws TypeError when the record's space is not registered
 */
export function hexString(record: ColorRecord): string {
  const alpha = record.alpha ?? 1;
  if (!(alpha >= 0 && alpha <= 1)) {
    throw new RangeError(`Alpha must be within [0, 1], got ${alpha}`);
  }
  const channels = noneAsZero(toGamut(record, "srgb").coords);
  const bytes = channels.map((c) => Math.round(c * BYTE_MAX));
  const alphaByte = Math.round(alpha * BYTE_MAX);
  if (alphaByte < BYTE_MAX) bytes.push(alphaByte);
  const digits = bytes.map((byte) => byte.toString(HEX_RADIX).padStart(2, "0"));
  return `#${digits.join("")}`;
}

/**
 * `rgb(R G B[ / A])`: the color mapped into srgb with `toGamut` (`none`
 * channels as 0), then written by `serialize` at the default precision,
 * so always `rgb()` with 0-255 values, e.g. `rgb(255 127.5 0)`. Alpha,
 * including `none`, is kept.
 *
 * @throws as {@link serialize}
 */
export function rgbString(record: ColorRecord): string {
  return serialize(toGamut(record, "srgb"));
}

/**
 * `hsl(H S% L%[ / A])`: the color mapped into the srgb gamut as hsl with
 * `toGamut`, then written by `serialize` at the default precision. The hue
 * is in [0, 360), or `none` for a gray (powerless hue, §7.2), e.g.
 * `hsl(none 0% 50%)`. Alpha, including `none`, is kept.
 *
 * @throws as {@link serialize}
 */
export function hslString(record: ColorRecord): string {
  return serialize(toGamut(record, "hsl"));
}
