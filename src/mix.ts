import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import {
  type HueInterpolation,
  interpolate,
  isPolarSpace,
} from "./internal/interpolate.js";
import { type ColorSpaceId, getColorSpace } from "./spaces/index.js";
import type { PolarSpaceId } from "./spaces/powerless.js";

export type { HueInterpolation };

/**
 * Options for `mix`. `hue` is only accepted when `space` is a polar space
 * (hsl, hwb, lch, oklch), as in CSS `<color-interpolation-method>`.
 *
 * @typeParam Space - the interpolation space
 */
export interface MixOptions<Space extends ColorSpaceId = ColorSpaceId> {
  /** The interpolation space, and the space of the result. Default oklab. */
  readonly space?: Space;
  /**
   * How hues are interpolated (CSS Color 4 §13.6). Default `"shorter"`.
   * Typed `never` unless `space` is a single polar space.
   */
  readonly hue?: [Space] extends [PolarSpaceId] ? HueInterpolation : never;
}

const DEFAULT_WEIGHT = 50;
const MAX_WEIGHT = 100;
/** CSS Color 4 §13.3: "If the host syntax does not define ... Oklab." */
const DEFAULT_SPACE = "oklab";
/** CSS Color 4 §13.6: "the default is shorter". */
const DEFAULT_HUE: HueInterpolation = "shorter";
const HUE_METHODS: ReadonlySet<string> = new Set<HueInterpolation>([
  "shorter",
  "longer",
  "increasing",
  "decreasing",
]);

function checkWeight(weight: unknown): number {
  if (typeof weight !== "number") {
    throw new TypeError(`weight must be a number, got ${typeof weight}`);
  }
  if (!(Number.isFinite(weight) && weight >= 0 && weight <= MAX_WEIGHT)) {
    throw new RangeError(
      `weight must be a number from 0 to ${MAX_WEIGHT}, got ${weight}`,
    );
  }
  return weight;
}

function checkOptions(options: unknown): {
  space: ColorSpaceId;
  hue: HueInterpolation;
} {
  if (options === undefined) return { space: DEFAULT_SPACE, hue: DEFAULT_HUE };
  if (typeof options !== "object" || options === null) {
    throw new TypeError("mix options must be an object");
  }
  const { space = DEFAULT_SPACE, hue } = options as {
    space?: unknown;
    hue?: unknown;
  };
  if (typeof space !== "string") {
    throw new TypeError(`Unknown color space: ${JSON.stringify(space)}`);
  }
  const { id } = getColorSpace(space);
  if (hue === undefined) return { space: id, hue: DEFAULT_HUE };
  if (typeof hue !== "string" || !HUE_METHODS.has(hue)) {
    throw new TypeError(`Unknown hue method: ${JSON.stringify(hue)}`);
  }
  if (!isPolarSpace(id)) {
    throw new TypeError(
      `hue only applies to polar spaces (hsl, hwb, lch, oklch), not ${id}`,
    );
  }
  return { space: id, hue: hue as HueInterpolation };
}

/**
 * Mix two colors, as CSS `color-mix(in <space>, a <weight>%, b)` does.
 *
 * Follows CSS Color 4 §13 interpolation: `none` channels are carried into
 * the interpolation space (individually, or as a whole analogous set, such
 * as oklch C and H to oklab a and b) and take the other color's value; a
 * channel that is `none` in both colors stays `none`. Interpolation is
 * premultiplied by alpha, so a transparent color contributes only its
 * alpha. Polar hues follow the `hue` method and are returned in [0, 360).
 *
 * The result is always in the interpolation space, also for `weight` 100
 * or 0, where it equals that color converted (with any `none` channel
 * filled from the other color). Nothing is gamut-mapped.
 *
 * @param a - the first color
 * @param b - the second color
 * @param weight - percentage (0-100) of `a` in the result; default 50
 * @param options - `space` (default `"oklab"`) and, for hsl, hwb, lch and
 *   oklch only, `hue` (default `"shorter"`)
 * @returns a new color in `options.space`
 * @throws TypeError when `a` or `b` is not a `Color`, `weight` is not a
 *   number, the space or hue method is unknown, or `hue` is given for a
 *   space that is not polar
 * @throws RangeError when `weight` is outside 0-100 or not finite, or a
 *   conversion result is not finite
 *
 * @example
 * mix(new Color("red"), new Color("blue"), 25, { space: "oklch" });
 * // 25% red, 75% blue, in oklch
 */
export function mix<Space extends ColorSpaceId = "oklab">(
  a: Color,
  b: Color,
  weight: number = DEFAULT_WEIGHT,
  options?: MixOptions<Space>,
): Color<Space> {
  assertColor(a, "a");
  assertColor(b, "b");
  const percent = checkWeight(weight);
  const { space, hue } = checkOptions(options);
  // §13.2: progress is "the amount of the second color".
  const progress = (MAX_WEIGHT - percent) / MAX_WEIGHT;
  const result = interpolate(a, b, progress, space, hue);
  return new Color(space as Space, result.coords, result.alpha);
}
