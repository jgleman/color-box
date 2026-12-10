import type { Color } from "./Color.js";
import { rotateHue } from "./internal/adjustOklch.js";
import { assertColor } from "./internal/assertColor.js";
import type { ColorSpaceId } from "./spaces/index.js";

const ANALOGOUS_ANGLE = 30;

/**
 * The analogous harmony: the color and its neighbours on the OKLCH hue
 * wheel, in the order `[color, hue + 30, hue - 30]` (the order 2.x used).
 *
 * Every result is in the input's own space and is not gamut-mapped. When
 * the OKLCH hue is `none` (a gray) there is nothing to rotate, so all three
 * elements are the input itself; a `Color` is immutable, so sharing the
 * instance is safe.
 *
 * @param color - the base color
 * @returns a tuple whose first element is `color` itself
 * @throws TypeError when `color` is not a `Color`
 *
 * @example
 * analogous(new Color("oklch", [0.5, 0.1, 100])).map((c) => c.coords[2]);
 * // [100, 130, 70]
 */
export function analogous<C extends ColorSpaceId>(
  color: Color<C>,
): [Color<C>, Color<C>, Color<C>] {
  assertColor(color);
  return [
    color,
    rotateHue(color, ANALOGOUS_ANGLE),
    rotateHue(color, -ANALOGOUS_ANGLE),
  ];
}
