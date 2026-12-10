import { ColorParseError } from "./ColorParseError.js";
import type { ColorRecord } from "./internal/ColorRecord.js";
import { parseColor } from "./internal/parse/parseColor.js";
import { serialize } from "./internal/serialize.js";
import type { Channel, ChannelTuple } from "./spaces/ColorSpace.js";
import { type ColorSpaceId, isColorSpaceId } from "./spaces/index.js";

const CHANNEL_COUNT = 3;
const MIN_ALPHA = 0;
const MAX_ALPHA = 1;
const DEFAULT_ALPHA = 1;
/** Arguments of `new Color(space, coords, alpha)`, alpha being optional. */
const MAX_NUMERIC_ARGUMENTS = 3;

function checkChannel(value: unknown): Channel {
  if (value === null) return null;
  if (typeof value !== "number") {
    throw new TypeError(
      `Color channels must be a number or null, got ${typeof value}`,
    );
  }
  if (!Number.isFinite(value)) {
    throw new RangeError(`Color channels must be finite, got ${value}`);
  }
  return value;
}

function checkAlpha(value: unknown): Channel {
  if (value === undefined) return DEFAULT_ALPHA;
  const alpha = checkChannel(value);
  if (alpha !== null && (alpha < MIN_ALPHA || alpha > MAX_ALPHA)) {
    throw new RangeError(
      `Alpha must be between ${MIN_ALPHA} and ${MAX_ALPHA}, got ${alpha}`,
    );
  }
  return alpha;
}

function checkCoords(value: unknown): ChannelTuple {
  if (!Array.isArray(value) || value.length !== CHANNEL_COUNT) {
    throw new TypeError(
      `Color coords must be an array of ${CHANNEL_COUNT} channels`,
    );
  }
  // Array.from builds a new array, so later changes to the caller's array
  // cannot reach the Color, and visits holes of a sparse array (map skips
  // them) so they are checked like `undefined`.
  return Array.from(value, checkChannel) as unknown as ChannelTuple;
}

function checkSpace(value: unknown): ColorSpaceId {
  if (typeof value !== "string" || !isColorSpaceId(value)) {
    throw new TypeError(`Unknown color space: ${JSON.stringify(value)}`);
  }
  return value;
}

function recordFromArguments(args: readonly unknown[]): ColorRecord {
  if (args.length === 1) {
    const [input] = args;
    if (typeof input !== "string") {
      throw new TypeError(
        `new Color(input) expects a string, got ${typeof input}`,
      );
    }
    const record = parseColor(input);
    if (record === null) throw new ColorParseError(input);
    return record;
  }
  if (args.length < 2 || args.length > MAX_NUMERIC_ARGUMENTS) {
    throw new TypeError(
      "new Color() expects a string or (space, coords, alpha?)",
    );
  }
  const [space, coords, alpha] = args;
  return {
    space: checkSpace(space),
    coords: checkCoords(coords),
    alpha: checkAlpha(alpha),
  };
}

/**
 * An immutable CSS Color 4 color, held exactly as given in its own space.
 *
 * Coordinates are stored at full precision and are not clamped: negative
 * chroma, hues outside [0, 360) and out-of-gamut values are kept as written.
 * `null` is CSS `none`; `NaN` and infinities are rejected.
 *
 * @typeParam Space - the color space id, inferred from the constructor
 */
export class Color<Space extends ColorSpaceId = ColorSpaceId>
  implements ColorRecord
{
  /** The CSS identifier of the space `coords` are expressed in. */
  readonly space: Space;
  /** The three channels in the space's order; `null` is `none`. Frozen. */
  readonly coords: readonly [Channel, Channel, Channel];
  /** 0 to 1, or `null` for `none`. Defaults to 1. */
  readonly alpha: Channel;

  /**
   * Parse a CSS Color 4 color string: hex, named colors, `transparent`, and
   * the `rgb()`, `hsl()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`
   * and `color()` functions.
   *
   * @throws ColorParseError when the string is not a supported color
   * @throws TypeError when the argument is not a string
   */
  constructor(input: string);
  /**
   * Create a color from coordinates in `space`, on CSS reference scales
   * (srgb 0-1, hsl saturation 0-100, oklch lightness 0-1, hue in degrees).
   * Values are stored unchanged, including out-of-range ones.
   *
   * @param alpha - 0 to 1, or `null` for `none`; defaults to 1
   * @throws TypeError for an unknown space, coords that are not three
   *   numbers or `null`s, or an alpha that is neither
   * @throws RangeError for a non-finite channel or an alpha outside 0-1
   */
  constructor(space: Space, coords: readonly Channel[], alpha?: Channel);
  constructor(...args: unknown[]) {
    const record = recordFromArguments(args);
    this.space = record.space as Space;
    this.coords = Object.freeze(record.coords) as ChannelTuple;
    this.alpha = record.alpha;
    Object.freeze(this);
  }

  /**
   * The color as a CSS string at the default precision, so template
   * literals work. See `formatColor(color, options)` for control over the
   * space and precision.
   *
   * @throws RangeError when a conversion needed to write it is not finite
   */
  toString(): string {
    return serialize(this);
  }
}
