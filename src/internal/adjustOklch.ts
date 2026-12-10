import { Color } from "../Color.js";
import { normalizeHue } from "../spaces/hue.js";
import type { ColorSpaceId } from "../spaces/index.js";
import { convert } from "./convert.js";

/** Percent amounts are divided by this before touching an OKLCH channel. */
const PERCENT_DIVISOR = 100;
/** OKLCH chroma that 100% stands for (CSS Color 4 reference range). */
const OKLCH_CHROMA_REFERENCE = 0.4;
const MIN_LIGHTNESS = 0;
const MAX_LIGHTNESS = 1;
const MIN_CHROMA = 0;

/** OKLCH channels with `none` lightness and chroma already read as 0. */
export interface OklchParts {
  readonly lightness: number;
  readonly chroma: number;
  /** `null` is `none`: the hue is powerless or was written as `none`. */
  readonly hue: number | null;
}

/**
 * Guard for adjuster amounts. Negative amounts are allowed.
 *
 * @throws TypeError when `amount` is not a number
 * @throws RangeError when `amount` is NaN or infinite
 */
export function assertAmount(
  amount: unknown,
  name = "amount",
): asserts amount is number {
  if (typeof amount !== "number") {
    throw new TypeError(`${name} must be a number, got ${typeof amount}`);
  }
  if (!Number.isFinite(amount)) {
    throw new RangeError(`${name} must be finite, got ${amount}`);
  }
}

function oklchParts(color: Color): OklchParts {
  // An oklch input is read as stored so explicit hues and exact values
  // survive; every other space goes through convert().
  const [lightness, chroma, hue] =
    color.space === "oklch" ? color.coords : convert(color, "oklch").coords;
  return { lightness: lightness ?? 0, chroma: chroma ?? 0, hue };
}

/**
 * Apply `adjust` to a color's OKLCH channels and return the result in the
 * color's own space, without gamut mapping.
 *
 * An oklch input is edited directly (no round trip), so its stored hue and
 * exact values survive. Other spaces are converted to oklch and back, where
 * a result in a polar space (hsl, hwb, lch) can have a powerless hue that
 * reads `null`. `none` lightness or chroma on an oklch input is read as 0,
 * and written back as 0 when anything changes (the `none` is lost).
 *
 * @param adjust - returns the new channels; returning equal channels
 *   means "no change"
 * @returns `color` itself when `adjust` leaves every channel unchanged,
 *   otherwise a new color with the same alpha
 */
export function adjustOklch<C extends ColorSpaceId>(
  color: Color<C>,
  adjust: (parts: OklchParts) => OklchParts,
): Color<C> {
  const before = oklchParts(color);
  const after = adjust(before);
  if (
    after.lightness === before.lightness &&
    after.chroma === before.chroma &&
    after.hue === before.hue
  ) {
    return color;
  }
  const coords = [after.lightness, after.chroma, after.hue] as const;
  if (color.space === "oklch") {
    return new Color(color.space, coords, color.alpha);
  }
  const back = convert(
    { space: "oklch", coords, alpha: color.alpha },
    color.space,
  );
  return new Color(color.space, back.coords, back.alpha);
}

/**
 * Add `percent` / 100 to OKLCH lightness, clamped to [0, 1].
 * `percent` must already be validated with `assertAmount`.
 */
export function shiftLightness<C extends ColorSpaceId>(
  color: Color<C>,
  percent: number,
): Color<C> {
  if (percent === 0) return color;
  return adjustOklch(color, (parts) => ({
    ...parts,
    lightness: Math.min(
      MAX_LIGHTNESS,
      Math.max(MIN_LIGHTNESS, parts.lightness + percent / PERCENT_DIVISOR),
    ),
  }));
}

/**
 * Add `percent` / 100 * 0.4 to OKLCH chroma, clamped to >= 0. Does nothing
 * when the hue is `none` (chroma without a hue has no direction, Open
 * question 5). `percent` must already be validated with `assertAmount`.
 */
export function shiftChroma<C extends ColorSpaceId>(
  color: Color<C>,
  percent: number,
): Color<C> {
  if (percent === 0) return color;
  return adjustOklch(color, (parts) => {
    if (parts.hue === null) return parts;
    const delta = (percent / PERCENT_DIVISOR) * OKLCH_CHROMA_REFERENCE;
    return { ...parts, chroma: Math.max(MIN_CHROMA, parts.chroma + delta) };
  });
}

/**
 * Add `degrees` to the OKLCH hue, normalised to [0, 360). Does nothing when
 * the hue is `none`. `degrees` must already be validated with
 * `assertAmount`. Harmony functions reuse this.
 */
export function rotateHue<C extends ColorSpaceId>(
  color: Color<C>,
  degrees: number,
): Color<C> {
  if (degrees === 0) return color;
  return adjustOklch(color, (parts) => {
    if (parts.hue === null) return parts;
    return { ...parts, hue: normalizeHue(parts.hue + degrees) };
  });
}
