import type { Color } from "./Color.js";
import { assertColor } from "./internal/assertColor.js";
import { channelIndex } from "./internal/channelAccess.js";
import { convert } from "./internal/convert.js";
import type { ColorSpaceChannels, ColorSpaceId } from "./spaces/index.js";

/**
 * Read one channel of a color in any space, converting if needed.
 *
 * A channel that is `none` in the converted color, including a hue that
 * conversion found powerless (a gray has no `oklch` hue), reads as `null`.
 *
 * @param space - the space to read the channel in
 * @param channel - a channel name of `space`, e.g. `"l"` for `"oklch"`
 * @returns the channel value, or `null` for `none`
 * @throws TypeError when `color` is not a `Color`, or `space` or `channel`
 *   is unknown (only reachable from untyped callers)
 * @throws RangeError when the conversion is not finite
 *
 * @example
 * getChannel(new Color("#ff0000"), "hsl", "s"); // 100
 */
export function getChannel<S extends ColorSpaceId>(
  color: Color,
  space: S,
  channel: ColorSpaceChannels[S][number],
): number | null {
  assertColor(color);
  const index = channelIndex(space, channel);
  return convert(color, space).coords[index];
}
