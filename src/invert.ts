import { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { toGamut } from "./toGamut.js";

const SRGB_CHANNEL_MAX = 1;

/**
 * The negative of a color: gamut-map to sRGB, then subtract each channel
 * from 1. Alpha is kept as is, including `none`.
 *
 * The gamut mapping comes first so a wide-gamut or out-of-range input
 * inverts to a value inside sRGB instead of a negative channel. Mapping
 * reads a `none` color channel as 0, so it inverts to 1 and the result
 * has no `none` color channels.
 *
 * @param color - the color to invert
 * @returns a new color in `srgb`
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * invert(new Color("#ff0000")).coords; // [0, 1, 1]
 */
export function invert(color: Color): Color<"srgb"> {
  assertColor(color);
  const mapped = toGamut(color, "srgb");
  const [red, green, blue] = mapped.coords;
  return new Color(
    "srgb",
    [
      SRGB_CHANNEL_MAX - (red ?? 0),
      SRGB_CHANNEL_MAX - (green ?? 0),
      SRGB_CHANNEL_MAX - (blue ?? 0),
    ],
    mapped.alpha,
  );
}
