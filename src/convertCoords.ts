import { checkCoords, checkSpace } from "./internal/checkColor.js";
import { convert as convertRecord } from "./internal/convert.js";
import type { Channel } from "./spaces/ColorSpace.js";
import type { ColorSpaceId } from "./spaces/index.js";

/**
 * Express coordinates in another space, without building a `Color`.
 *
 * The same conversion as `convert`: `convertCoords(color.space,
 * color.coords, to)` always equals `convert(color, to).coords`. Use it in
 * hot loops, such as painting a gradient or a color picker pixel by pixel,
 * where creating a `Color` per value costs several times the conversion
 * itself. There is no alpha; it would be copied unchanged anyway.
 *
 * `coords` are checked as `new Color(from, coords)` checks them. `none`
 * (`null`) converts as 0; a polar result whose hue is powerless gets a `none`
 * hue. Unlike `color.coords`, the result is a new, unfrozen array that the
 * caller owns, also when `from` and `to` are the same space. The input is
 * never modified.
 *
 * @param from - the space `coords` are in
 * @param coords - three channels on the CSS reference scales, `null` for none
 * @param to - the target space id
 * @returns the three channels in `to`
 * @throws TypeError when `from` or `to` is unknown, or `coords` is not three
 *   numbers or `null`s
 * @throws RangeError when a channel, or a converted channel, is not finite
 *
 * @example
 * convertCoords("oklch", [0.7, 0.1, 30], "srgb"); // [0.8367..., 0.5266..., 0.4751...]
 */
export function convertCoords(
  from: ColorSpaceId,
  coords: readonly Channel[],
  to: ColorSpaceId,
): [Channel, Channel, Channel] {
  const record = {
    space: checkSpace(from),
    coords: checkCoords(coords),
    alpha: null,
  };
  // Fresh either way: checkCoords copies, and every conversion step returns a
  // new array, so the caller may change the result freely.
  return convertRecord(record, to).coords as [Channel, Channel, Channel];
}
