import { checkCoords, checkSpace } from "./internal/checkColor.js";
import { inGamut as inGamutRecord } from "./internal/gamut.js";
import type { Channel } from "./spaces/ColorSpace.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Whether coordinates are inside the gamut of a space, without building a
 * `Color`.
 *
 * The same check as `inGamut`: `inGamutCoords(color.space, color.coords,
 * space, epsilon)` always equals `inGamut(color, space, epsilon)`. Use it in
 * hot loops, such as searching for a gamut edge, where creating a `Color` per
 * value costs more than the check itself.
 *
 * `coords` are checked as `new Color(from, coords)` checks them. Each channel
 * may be up to `epsilon` past its bounds. Unbounded spaces (xyz, lab, lch,
 * oklab, oklch) always return true; hsl and hwb are checked in srgb. `none`
 * counts as 0. The input is never modified.
 *
 * @param from - the space `coords` are in
 * @param coords - three channels on the CSS reference scales, `null` for none
 * @param space - the space whose gamut is checked
 * @param epsilon - tolerance in channel units of the checked space; 0 for
 *   exact bounds. Omit for the library default (0.000075).
 * @throws TypeError when `from` or `space` is unknown, or `coords` is not
 *   three numbers or `null`s
 * @throws RangeError when a channel is not finite, `epsilon` is negative or
 *   not finite, or a conversion is not finite
 *
 * @example
 * inGamutCoords("display-p3", [1, 0, 0], "srgb"); // false
 */
export function inGamutCoords(
  from: ColorSpaceId,
  coords: readonly Channel[],
  space: ColorSpaceId,
  epsilon?: number,
): boolean {
  const record = {
    space: checkSpace(from),
    coords: checkCoords(coords),
    alpha: null,
  };
  return inGamutRecord(record, space, epsilon);
}
